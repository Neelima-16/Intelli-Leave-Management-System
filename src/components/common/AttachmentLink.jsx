import React, { useState } from 'react';
import { Download, ExternalLink, FileText } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { leaveService } from '../../services';

/**
 * Displays a leave attachment name and an authenticated View/Download button when `supportingDocUrl`
 * is provided by the backend API.
 */
export function AttachmentLink({ app, emptyText = null }) {
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(false);

  const fileName = app?.supportingDocName;
  if (!fileName) {
    return emptyText ? <span>{emptyText}</span> : null;
  }

  const hasRemoteUrl = Boolean(app?.supportingDocUrl && app?.id);

  const handleOpenAttachment = async () => {
    if (!hasRemoteUrl || loading) return;
    setLoading(true);
    try {
      const blob = await leaveService.fetchAttachmentBlob({ leaveApplicationId: app.id });
      const blobUrl = URL.createObjectURL(blob);
      const opened = window.open(blobUrl, '_blank', 'noopener,noreferrer');
      if (!opened) {
        const anchor = document.createElement('a');
        anchor.href = blobUrl;
        anchor.download = fileName;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      }
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch (err) {
      pushToast({
        title: 'Attachment Unavailable',
        message: err?.message || 'Unable to load the supporting document.',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-1)' }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-1)' }}>
        <FileText size={13} aria-hidden="true" />
        {fileName}
      </span>
      {hasRemoteUrl ? (
        <button
          type="button"
          className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
          onClick={handleOpenAttachment}
          disabled={loading}
          aria-label={`Open supporting document ${fileName}`}
        >
          {loading ? (
            'Loading...'
          ) : (
            <>
              <Download size={12} aria-hidden="true" />
              View / Download
              <ExternalLink size={11} aria-hidden="true" />
            </>
          )}
        </button>
      ) : (
        <span style={{ fontSize: '0.78rem', opacity: 0.8 }}>(Demo metadata)</span>
      )}
    </span>
  );
}
