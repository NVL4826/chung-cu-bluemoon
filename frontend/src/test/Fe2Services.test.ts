import { describe, expect, it } from 'vitest';
import { feeBatchService } from '../services/feeBatch.service';
import { invoiceService } from '../services/invoice.service';
import { paymentService } from '../services/payment.service';
import { feeCollectionService, feeTypeService } from '../services/fee.service';

describe('FE-2 money-path services', () => {
  it('fee batch service exposes the full draft lifecycle', () => {
    for (const method of ['list', 'getById', 'createDraft', 'updateDraft', 'preview', 'issue', 'close', 'cancelDraft', 'replace']) {
      expect(typeof (feeBatchService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });

  it('invoice service exposes candidates, create and cancel', () => {
    for (const method of ['list', 'getById', 'create', 'cancel', 'candidates', 'listByHousehold']) {
      expect(typeof (invoiceService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });

  it('payment service exposes cash and QR flows without a callback-token helper', () => {
    for (const method of ['recordCash', 'cancelPayment', 'createQrForInvoice', 'createQrForDonation', 'confirmQr', 'expireQr', 'resolveQr', 'confirmQrRefund']) {
      expect(typeof (paymentService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
    expect((paymentService as unknown as Record<string, unknown>).confirmQrWithCallbackToken).toBeUndefined();
  });

  it('manual fee collection creation and mark-paid are gone; fee type stop-applying exists', () => {
    const collections = feeCollectionService as unknown as Record<string, unknown>;
    expect(collections.create).toBeUndefined();
    expect(collections.markPaid).toBeUndefined();
    expect(typeof (feeTypeService as unknown as Record<string, unknown>).stopApplying).toBe('function');
  });
});
