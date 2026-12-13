import { apiRequest } from './api';

/**
 * Fetch real user dashboard summary metrics and recent AI study conversations.
 */
export async function getDashboardSummary() {
  return apiRequest('/api/dashboard', { method: 'GET' });
}
