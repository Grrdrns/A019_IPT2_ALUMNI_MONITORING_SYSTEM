import './ConfirmDialog.css'

const ConfirmDialog = ({
  isOpen,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  type = 'warning',
  onConfirm,
  onCancel,
  confirmDisabled = false,
  confirmLoading = false,
  confirmLoadingText = 'Processing...',
  cancelDisabled = false,
  hideCancel = false
}) => {
  if (!isOpen) return null

  return (
    <div className="confirm-dialog-overlay" onClick={onCancel}>
      <div
        className="confirm-dialog-content"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
      >
        <div className={`confirm-dialog-icon confirm-dialog-${type}`}>
          {type === 'danger' ? '⚠️' : type === 'warning' ? '⚠' : 'ℹ'}
        </div>
        <h3 id="confirm-dialog-title" className="confirm-dialog-title">{title}</h3>
        <div id="confirm-dialog-message" className="confirm-dialog-message">{message}</div>
        <div className="confirm-dialog-actions">
          {!hideCancel && (
            <button
              className="confirm-dialog-btn confirm-dialog-btn-cancel"
              onClick={onCancel}
              disabled={cancelDisabled || confirmLoading}
            >
              {cancelText}
            </button>
          )}
          <button
            className={`confirm-dialog-btn confirm-dialog-btn-${type}`}
            onClick={onConfirm}
            disabled={confirmDisabled || confirmLoading}
            autoFocus
          >
            {confirmLoading ? confirmLoadingText : confirmText}
          </button>
        </div>
      </div>
    </div>
  )
}

export default ConfirmDialog

