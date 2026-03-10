import Swal from 'sweetalert2';

const baseClasses = {
  popup: 'swal-popup',
  title: 'swal-title',
  htmlContainer: 'swal-text',
};

export const showAlert = ({
  icon = 'success',
  title = '',
  text = '',
  confirmText = 'OK',
  showCancel = false,
  cancelText = 'Cancel',
  tone = 'primary',
  allowOutsideClick = true,
  allowEscapeKey = true,
} = {}) => {
  return Swal.fire({
    icon,
    title,
    text,
    confirmButtonText: confirmText,
    showCancelButton: showCancel,
    cancelButtonText: cancelText,
    buttonsStyling: false,
    allowOutsideClick,
    allowEscapeKey,
    customClass: {
      ...baseClasses,
      confirmButton: `swal-btn ${tone === 'danger' ? 'swal-btn--danger' : 'swal-btn--primary'}`,
      cancelButton: 'swal-btn swal-btn--neutral',
    },
  });
};

// Loading indicator for page transitions and async operations
let loadingSwal = null;

export const showLoading = ({
  title = 'Loading...',
  text = 'Please wait',
  allowOutsideClick = false,
  allowEscapeKey = false,
} = {}) => {
  if (loadingSwal) {
    // Update existing loading modal
    Swal.update({
      title,
      text,
    });
    return loadingSwal;
  }

  loadingSwal = Swal.fire({
    title,
    text,
    allowOutsideClick,
    allowEscapeKey,
    showConfirmButton: false,
    showCancelButton: false,
    didOpen: () => {
      Swal.showLoading();
    },
    customClass: {
      ...baseClasses,
    },
  });

  return loadingSwal;
};

export const hideLoading = () => {
  if (loadingSwal) {
    Swal.close();
    loadingSwal = null;
  }
};

export const updateLoading = ({ title, text } = {}) => {
  if (loadingSwal) {
    Swal.update({
      title: title !== undefined ? title : loadingSwal.title,
      text: text !== undefined ? text : loadingSwal.text,
    });
  }
};

