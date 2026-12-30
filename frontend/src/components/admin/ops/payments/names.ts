import type { AdminPayment, AdminRefund } from '@/types/admin';

export const GATEWAY: Record<AdminPayment['gateway'], string> = { cashfree: 'Cashfree', cod: 'Cash on delivery', simulator: 'Test payment' };

export const gatewayName = ({ gateway, is_test }: AdminPayment) => GATEWAY[gateway] + (is_test ? ', test mode' : '');

export const REFUND_MODE: Record<AdminRefund['mode'], string> = { gateway: 'to the original payment method', manual: 'paid by hand' };

const METHODS: Record<string, string> = { upi: 'UPI', netbanking: 'Net banking', emi: 'EMI', simulator: 'Simulator' };

/** "debit_card" → "Debit card" */
export const methodName = (method: string) => METHODS[method] ?? method.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());
