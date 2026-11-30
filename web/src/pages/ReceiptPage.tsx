/**
 * Receipt scanning (FR3): take a photo or upload one (JPEG, PNG or WebP up to 10 MB),
 * then follow the status while it is processed in the background. The user can leave
 * and come back (the receipt id is in the URL). Failure offers manual entry (FR3.5).
 */
import { useEffect, useState, type ChangeEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { RECEIPT_MIME_TYPES } from '../../../shared/domain.ts';
import type { Receipt, ReceiptLine } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { FieldError } from '../components/FieldError.tsx';
import { ReceiptReview } from '../components/ReceiptReview.tsx';
import { receiptFailureLabel, receiptStatusLabel, t } from '../i18n.ts';
import { prepareReceiptImage } from '../receipt-image.ts';

const POLL_MS = 2000;
/**
 * R-02 safety net: stop polling a receipt that is still `uploaded` or `processing` after
 * this long and show the FR3.5 failure view. The server fails such a receipt after 2
 * minutes (not started) or 10 minutes (processing), so the poll normally ends sooner.
 */
export const RECEIPT_POLL_LIMIT_MS = 12 * 60 * 1000;

function UploadForm() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(undefined);
    try {
      // R-01: format and size check (FR3.1), then shrink to the upload limits.
      const upload = await prepareReceiptImage(file);
      const receipt = await api.uploadReceipt(upload);
      navigate(`/receipt/${receipt.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section data-testid="receipt-upload">
      <h1>{t('receipt.title')}</h1>
      <p className="muted">{t('receipt.formats')}</p>
      <div className="actions">
        <label className="button primary">
          {t('receipt.takePhoto')}
          <input type="file" accept="image/*" capture="environment" hidden disabled={busy} onChange={onFile} data-testid="receipt-camera-input" />
        </label>
        <label className="button">
          {t('receipt.upload')}
          <input type="file" accept={RECEIPT_MIME_TYPES.join(',')} hidden disabled={busy} onChange={onFile} data-testid="receipt-file-input" />
        </label>
      </div>
      {busy && <p>{t('common.loading')}</p>}
      <FieldError message={error} testId="receipt-upload-error" />
    </section>
  );
}

function ReceiptStatus({ id }: { id: string }) {
  const navigate = useNavigate();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [lines, setLines] = useState<ReceiptLine[]>([]);
  const [error, setError] = useState<string | undefined>();
  const [done, setDone] = useState<string | undefined>();

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();
    async function poll() {
      try {
        const view = await api.getReceipt(id);
        if (!active) return;
        setLines(view.lines);
        const pending = view.receipt.status === 'uploaded' || view.receipt.status === 'processing';
        if (pending && Date.now() - startedAt >= RECEIPT_POLL_LIMIT_MS) {
          // R-02 safety net: stop polling and show the FR3.5 failure view with manual entry.
          setReceipt({ ...view.receipt, status: 'failed', failureReason: 'stuck' });
          return;
        }
        setReceipt(view.receipt);
        if (pending) timer = setTimeout(poll, POLL_MS);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : t('errors.generic'));
      }
    }
    void poll();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [id]);

  if (done) {
    return (
      <section className="card" data-testid="receipt-done">
        <p>{done}</p>
        <div className="actions">
          <Link to="/inventory" className="button primary" data-testid="receipt-go-inventory-link">{t('nav.inventory')}</Link>
          <Link to="/receipt" className="button" data-testid="receipt-new-scan-link">{t('receipt.newScan')}</Link>
        </div>
      </section>
    );
  }

  return (
    <section data-testid="receipt-status">
      <h1>{t('receipt.title')}</h1>
      <FieldError message={error} testId="receipt-status-error" />
      {receipt && (
        <p className="card" data-testid="receipt-status-label" data-status={receipt.status}>
          {receiptStatusLabel(receipt.status)}
        </p>
      )}
      {(receipt?.status === 'uploaded' || receipt?.status === 'processing') && <p className="muted">{t('receipt.canLeave')}</p>}
      {receipt?.status === 'failed' && (
        <div className="card">
          <p>{receipt.failureReason ? receiptFailureLabel(receipt.failureReason) : t('errors.generic')}</p>
          <div className="actions">
            <Link to="/inventory?add=1" className="button primary" data-testid="receipt-manual-entry-link">{t('receipt.manualEntry')}</Link>
            <Link to="/receipt" className="button" data-testid="receipt-retry-link">{t('receipt.newScan')}</Link>
          </div>
        </div>
      )}
      {receipt?.status === 'ready' && (
        <ReceiptReview
          receiptId={receipt.id}
          lines={lines}
          onConfirmed={() => setDone(t('receipt.confirmed'))}
          onDiscarded={() => navigate('/receipt')}
        />
      )}
    </section>
  );
}

export function ReceiptPage() {
  const { id } = useParams();
  return id ? <ReceiptStatus key={id} id={id} /> : <UploadForm />;
}
