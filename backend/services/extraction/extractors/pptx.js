const fs = require("fs");
const path = require("path");
const JSZip = require("jszip");
const { XMLParser } = require("fast-xml-parser");

const MAX_SLIDES = 500;
const MAX_XML_ENTRY_BYTES = 5 * 1024 * 1024; // 5 MB per XML entry

const xmlParser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  trimValues: false
});

/**
 * Recursively collects text runs (<a:t>) grouped by paragraph (<a:p>) from a
 * fast-xml-parser ordered AST so slide bullet points remain readable.
 */
function extractSlideTextFromAst(nodes) {
  const paragraphs = [];

  function collectRuns(nodeList, runs) {
    if (!Array.isArray(nodeList)) return;
    for (const node of nodeList) {
      if (!node || typeof node !== "object") continue;

      if ("a:t" in node) {
        const children = node["a:t"];
        if (Array.isArray(children)) {
          for (const child of children) {
            if (child && typeof child["#text"] === "string") {
              runs.push(child["#text"]);
            } else if (child && typeof child["#text"] === "number") {
              runs.push(String(child["#text"]));
            }
          }
        }
        continue;
      }

      for (const key of Object.keys(node)) {
        if (key === ":@" || key === "#text") continue;
        if (Array.isArray(node[key])) {
          collectRuns(node[key], runs);
        }
      }
    }
  }

  function walk(nodeList) {
    if (!Array.isArray(nodeList)) return;
    for (const node of nodeList) {
      if (!node || typeof node !== "object") continue;

      if ("a:p" in node) {
        const runs = [];
        collectRuns(node["a:p"], runs);
        const line = runs.join("").replace(/\s+/g, " ").trim();
        if (line.length > 0) {
          paragraphs.push(line);
        }
        continue;
      }

      for (const key of Object.keys(node)) {
        if (key === ":@" || key === "#text") continue;
        if (Array.isArray(node[key])) {
          walk(node[key]);
        }
      }
    }
  }

  walk(nodes);
  return paragraphs.join("\n").trim();
}

/**
 * Parses an XML string safely into extracted slide/notes text.
 */
function parseSlideXmlText(xmlString) {
  const ast = xmlParser.parse(xmlString);
  return extractSlideTextFromAst(ast);
}

/**
 * Resolves the notesSlide XML path linked to slideN.xml via its .rels file,
 * falling back to matching by slide number when present.
 */
async function resolveNotesPathForSlide(zip, slideNumber) {
  const relsPath = `ppt/slides/_rels/slide${slideNumber}.xml.rels`;
  const relsEntry = zip.file(relsPath);

  if (relsEntry) {
    try {
      const relsXml = await relsEntry.async("string");
      if (Buffer.byteLength(relsXml, "utf8") <= MAX_XML_ENTRY_BYTES) {
        const ast = xmlParser.parse(relsXml);
        for (const node of ast) {
          if (!node || !Array.isArray(node.Relationships)) continue;
          for (const rel of node.Relationships) {
            const attrs = rel && rel[":@"];
            if (!attrs) continue;
            const target = attrs["@_Target"] || "";
            const type = attrs["@_Type"] || "";
            if (type.includes("notesSlide") || /notesSlides\/notesSlide\d+\.xml/i.test(target)) {
              const normalized = path.posix.normalize(path.posix.join("ppt/slides", target));
              if (zip.file(normalized)) {
                return normalized;
              }
            }
          }
        }
      }
    } catch (_) {
      // Fall back to direct filename match below
    }
  }

  const fallbackPath = `ppt/notesSlides/notesSlide${slideNumber}.xml`;
  return zip.file(fallbackPath) ? fallbackPath : null;
}

/**
 * Extracts slide text and speaker notes in-memory from .pptx and .ppsx files.
 * Enforces slide count and per-XML entry size caps without writing zip contents to disk.
 */
async function extract(input) {
  const readStart = Date.now();
  const rawBuffer = input.buffer || (await fs.promises.readFile(input.filePath));
  const fileReadMs = input.buffer ? 0 : Date.now() - readStart;
  const parseStart = Date.now();

  let zip;
  try {
    zip = await JSZip.loadAsync(rawBuffer);
  } catch (_) {
    return {
      status: "failed",
      statusReason: "Presentation file is corrupted or unreadable.",
      units: [],
      slideCount: 0,
      warnings: [],
      timings: { fileReadMs, parseMs: Date.now() - parseStart }
    };
  }

  const slideEntries = [];
  for (const entryName of Object.keys(zip.files)) {
    const match = entryName.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
    if (match && !zip.files[entryName].dir) {
      slideEntries.push({
        slideNumber: Number(match[1]),
        entryName
      });
    }
  }

  slideEntries.sort((a, b) => a.slideNumber - b.slideNumber);

  const warnings = [];
  const totalSlides = slideEntries.length;
  const slidesToProcess = slideEntries.slice(0, MAX_SLIDES);
  if (totalSlides > MAX_SLIDES) {
    warnings.push("truncated");
  }

  const units = [];

  for (const { slideNumber, entryName } of slidesToProcess) {
    const slideXml = await zip.file(entryName).async("string");
    if (Buffer.byteLength(slideXml, "utf8") > MAX_XML_ENTRY_BYTES) {
      return {
        status: "failed",
        statusReason: "Presentation too large",
        units: [],
        slideCount: totalSlides,
        warnings
      };
    }

    let slideText = parseSlideXmlText(slideXml);

    const notesPath = await resolveNotesPathForSlide(zip, slideNumber);
    if (notesPath) {
      const notesXml = await zip.file(notesPath).async("string");
      if (Buffer.byteLength(notesXml, "utf8") > MAX_XML_ENTRY_BYTES) {
        return {
          status: "failed",
          statusReason: "Presentation too large",
          units: [],
          slideCount: totalSlides,
          warnings
        };
      }
      const notesText = parseSlideXmlText(notesXml);
      if (notesText) {
        slideText = slideText ? `${slideText}\n\nSpeaker notes: ${notesText}` : `Speaker notes: ${notesText}`;
      }
    }

    if (slideText.trim().length > 0) {
      units.push({
        text: slideText.trim(),
        kind: "slide",
        index: slideNumber
      });
    }
  }

  if (units.length === 0 && totalSlides > 0) {
    return {
      status: "low_text",
      statusReason: "No readable text found in presentation slides.",
      units: [],
      slideCount: totalSlides,
      warnings,
      timings: { fileReadMs, parseMs: Date.now() - parseStart }
    };
  }

  return {
    units,
    slideCount: totalSlides,
    warnings,
    timings: { fileReadMs, parseMs: Date.now() - parseStart }
  };
}

module.exports = {
  extract,
  extractSlideTextFromAst,
  MAX_SLIDES,
  MAX_XML_ENTRY_BYTES
};
