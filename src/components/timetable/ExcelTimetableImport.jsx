import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import {
  downloadSampleTimetableTemplate,
  parseTimetableExcelFile,
} from '../../utils/timetableHelpers';

export function ExcelTimetableImport({
  hodUser,
  facultyDirectory,
  existingTimetables,
  onConfirmImport,
}) {
  const fileInputRef = useRef(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [confirmOverwriteChecked, setConfirmOverwriteChecked] = useState(false);
  const [parseResult, setParseResult] = useState(null);
  const [currentFile, setCurrentFile] = useState(null);
  const [importStatus, setImportStatus] = useState({ type: '', text: '' });

  const runParse = async (file, shouldReplace) => {
    try {
      const result = await parseTimetableExcelFile(file, {
        department: hodUser.department,
        facultyDirectory,
        existingTimetables,
        replaceExisting: shouldReplace,
      });
      setParseResult(result);
    } catch {
      setImportStatus({
        type: 'error',
        text: 'Could not read the selected Excel file. Please ensure it is a valid .xlsx or .xls workbook.',
      });
      setParseResult(null);
    }
  };

  const handleFileSelected = async (e) => {
    const file = e.target.files?.[0];
    setImportStatus({ type: '', text: '' });
    setConfirmOverwriteChecked(false);
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
      setImportStatus({
        type: 'error',
        text: 'Unsupported file format. Please upload a .xlsx or .xls Excel file.',
      });
      return;
    }

    setSelectedFileName(file.name);
    setCurrentFile(file);
    await runParse(file, replaceExisting);
  };

  const handleToggleMode = async (shouldReplace) => {
    setReplaceExisting(shouldReplace);
    setConfirmOverwriteChecked(false);
    if (currentFile) {
      await runParse(currentFile, shouldReplace);
    }
  };

  const handleCancel = () => {
    setSelectedFileName('');
    setCurrentFile(null);
    setParseResult(null);
    setReplaceExisting(false);
    setConfirmOverwriteChecked(false);
    setImportStatus({ type: '', text: '' });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleConfirm = async () => {
    if (!parseResult || parseResult.validRows.length === 0) return;
    if (replaceExisting && !confirmOverwriteChecked) {
      setImportStatus({
        type: 'error',
        text: 'Please confirm that you want to replace the existing department timetable.',
      });
      return;
    }

    const res = await onConfirmImport({
      hodUser,
      validRows: parseResult.validRows,
      replaceExisting,
    });

    if (!res.ok) {
      setImportStatus({ type: 'error', text: res.message });
      return;
    }

    const total = parseResult.totalFound;
    const valid = parseResult.validRows.length;
    const invalid = parseResult.invalidRows.length;
    const duplicates = parseResult.duplicateRows.length;

    handleCancel();
    setImportStatus({
      type: 'success',
      text: `Import Complete — Total found: ${total} · Valid: ${valid} · Invalid skipped: ${invalid} · Duplicates skipped: ${duplicates} · Successfully imported: ${res.importedCount} record(s).`,
    });
  };

  return (
    <section className="dash-panel" aria-labelledby="excel-upload-heading">
      <div className="dash-panel__header">
        <h2 id="excel-upload-heading" className="dash-panel__title">
          <FileSpreadsheet size={16} aria-hidden="true" />
          Excel Timetable Upload (.xlsx / .xls)
        </h2>
        <button
          type="button"
          className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
          onClick={() => downloadSampleTimetableTemplate(hodUser.department)}
        >
          <Download size={14} aria-hidden="true" />
          Download Sample Template
        </button>
      </div>

      <div className="dash-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {importStatus.text && (
          <div
            className={`dash-action-notice ${
              importStatus.type === 'error'
                ? 'dash-action-notice--error'
                : 'dash-action-notice--success'
            }`}
            role={importStatus.type === 'error' ? 'alert' : 'status'}
          >
            <span>{importStatus.text}</span>
            <button
              type="button"
              className="dash-action-notice__close"
              onClick={() => setImportStatus({ type: '', text: '' })}
            >
              Dismiss
            </button>
          </div>
        )}

        <div
          style={{
            border: '1px dashed var(--dash-border)',
            borderRadius: 'var(--radius-sm)', cornerShape: 'var(--corner-curve)',
            backgroundColor: 'var(--dash-surface-alt)',
            padding: 'var(--space-2)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-2)',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)' }}>
            <label
              htmlFor="hod-excel-input"
              className="dash-action-btn dash-action-btn--navy dash-action-btn--sm"
            >
              <Upload size={14} aria-hidden="true" />
              Select Excel File
            </label>
            <input
              ref={fileInputRef}
              id="hod-excel-input"
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFileSelected}
              style={{ display: 'none' }}
            />
            <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--dash-text)' }}>
              {selectedFileName ? `Selected file: ${selectedFileName}` : 'No Excel file selected (.xlsx or .xls)'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-1)', fontSize: '0.82rem', fontWeight: 600, color: 'var(--dash-text)', cursor: 'pointer' }}>
              <input
                type="radio"
                name="tt-import-mode"
                checked={!replaceExisting}
                onChange={() => handleToggleMode(false)}
              />
              Append to Existing
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-1)', fontSize: '0.82rem', fontWeight: 600, color: 'var(--dash-text)', cursor: 'pointer' }}>
              <input
                type="radio"
                name="tt-import-mode"
                checked={replaceExisting}
                onChange={() => handleToggleMode(true)}
              />
              Replace Department Timetable
            </label>
          </div>
        </div>

        <div style={{ fontSize: '0.78rem', color: 'var(--dash-muted)' }}>
          <strong>Required Columns:</strong> Department, Faculty ID, Faculty Name, Day, Start Time,
          End Time, Subject, Section, Room
        </div>

        {parseResult && parseResult.missingColumns.length > 0 && (
          <div className="dash-action-notice dash-action-notice--error" role="alert">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={16} aria-hidden="true" />
              Missing required Excel column(s): {parseResult.missingColumns.join(', ')}. Please
              use the sample template.
            </span>
          </div>
        )}

        {parseResult && parseResult.missingColumns.length === 0 && (
          <>
            <div className="dash-kpi-grid">
              <div className="dash-kpi-card">
                <div className="dash-kpi-card__label">Total Records Found</div>
                <div className="dash-kpi-card__value">{parseResult.totalFound}</div>
              </div>
              <div className="dash-kpi-card dash-kpi-card--teal">
                <div className="dash-kpi-card__label">Valid Records</div>
                <div className="dash-kpi-card__value">{parseResult.validRows.length}</div>
              </div>
              <div className="dash-kpi-card dash-kpi-card--rose">
                <div className="dash-kpi-card__label">Invalid Records</div>
                <div className="dash-kpi-card__value">{parseResult.invalidRows.length}</div>
              </div>
              <div className="dash-kpi-card dash-kpi-card--slate">
                <div className="dash-kpi-card__label">Duplicate Records</div>
                <div className="dash-kpi-card__value">{parseResult.duplicateRows.length}</div>
              </div>
            </div>

            {parseResult.previewRows.length > 0 && (
              <div className="dash-table-wrap" style={{ border: '1px solid var(--dash-border)', borderRadius: 'var(--radius-sm)', cornerShape: 'var(--corner-curve)' }}>
                <table className="dash-table">
                  <thead>
                    <tr>
                      <th scope="col">Row</th>
                      <th scope="col">Faculty ID</th>
                      <th scope="col">Faculty</th>
                      <th scope="col">Day &amp; Time</th>
                      <th scope="col">Section / Subject</th>
                      <th scope="col">Room</th>
                      <th scope="col">Validation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parseResult.previewRows.map((row) => (
                      <tr key={row.rowNumber}>
                        <td className="dash-table__strong">#{row.rowNumber}</td>
                        <td>{row.employeeId || '—'}</td>
                        <td>{row.facultyName || '—'}</td>
                        <td>
                          {row.day || '—'} · {row.startTime || '?'}–{row.endTime || '?'}
                        </td>
                        <td>
                          {row.className || '—'} · {row.subject || '—'}
                        </td>
                        <td>{row.room || '—'}</td>
                        <td>
                          {row.isValid ? (
                            <span className="dash-status-pill dash-status-pill--approved">
                              Valid
                            </span>
                          ) : (
                            <span
                              className="dash-status-pill dash-status-pill--rejected"
                              title={row.errors.join(' ')}
                              style={{ whiteSpace: 'normal', display: 'inline-block' }}
                            >
                              {row.errors.join(' ')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {replaceExisting && (
              <label
                className="dash-action-notice dash-action-notice--error"
                style={{
                  justifyContent: 'flex-start',
                  gap: '8px',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={confirmOverwriteChecked}
                  onChange={(e) => setConfirmOverwriteChecked(e.target.checked)}
                />
                Confirm replacement of existing {hodUser.department} timetable records with these{' '}
                {parseResult.validRows.length} valid entries.
              </label>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-1)', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="dash-action-btn dash-action-btn--outline"
                onClick={handleCancel}
              >
                <X size={15} aria-hidden="true" />
                Cancel Import
              </button>
              <button
                type="button"
                className="dash-action-btn dash-action-btn--teal"
                disabled={
                  parseResult.validRows.length === 0 ||
                  (replaceExisting && !confirmOverwriteChecked)
                }
                onClick={handleConfirm}
              >
                <CheckCircle2 size={15} aria-hidden="true" />
                Confirm Import ({parseResult.validRows.length} Valid)
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
