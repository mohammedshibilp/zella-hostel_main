import api from './api';
import { FeeReceipt } from '../types';

export const feeReceiptService = {
  async getReceipts(params?: { guest_id?: number; payment_mode?: string }): Promise<FeeReceipt[]> {
    const response = await api.get('/fee-receipts', {
      params: { ...params, _t: Date.now() },
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    });
    return response.data;
  },

  async getReceipt(id: number): Promise<FeeReceipt> {
    const response = await api.get(`/fee-receipts/${id}`);
    return response.data;
  },

  async getNextReceiptNumber(): Promise<string> {
    const response = await api.get<{ receipt_no: string }>('/fee-receipts/next-number', {
      params: { _t: Date.now() },
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    });
    return response.data.receipt_no;
  },

  async createReceipt(receiptData: any): Promise<FeeReceipt> {
    const response = await api.post('/fee-receipts', receiptData);
    return response.data;
  },

  async updateReceipt(id: number, receiptData: Partial<FeeReceipt>): Promise<FeeReceipt> {
    const response = await api.put(`/fee-receipts/${id}`, receiptData);
    return response.data;
  },
};
