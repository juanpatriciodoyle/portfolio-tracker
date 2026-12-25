import { AnimatePresence } from 'motion/react';
import { useState } from 'react';
import { useDeleteAccount } from '../../hooks/useDeleteAccount';
import { useTranslation } from '../../i18n/useTranslation';
import Modal from '../Modal';

interface DeleteAccountProps {
  /** The account is gone: forget what this browser kept and leave. */
  onDeleted: () => void;
}

/** Erases the account and everything in it, after saying what that means. */
export default function DeleteAccount({ onDeleted }: DeleteAccountProps) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const { remove, pending, failed, reset } = useDeleteAccount(onDeleted);

  const close = () => {
    setAsking(false);
    reset();
  };

  return (
    <>
      <button type="button" className="profile-text-button profile-text-button--danger" onClick={() => setAsking(true)}>
        {t('account.delete')}
      </button>
      <AnimatePresence>
        {asking && (
          <Modal label={t('account.delete.title')} onClose={close}>
            <div className="delete-account">
              <h2>{t('account.delete.title')}</h2>
              <p>{t('account.delete.body')}</p>
              <p>{t('account.delete.backups')}</p>
              {failed && (
                <p className="form-error-text" role="alert">
                  {t('account.delete.failed')}
                </p>
              )}
              <div className="delete-account__actions">
                <button type="button" className="btn-secondary-cancel" onClick={close}>
                  {t('common.cancel')}
                </button>
                <button type="button" className="profile-danger-button delete-account__confirm" onClick={() => void remove()} disabled={pending} aria-busy={pending}>
                  {pending ? t('account.delete.deleting') : t('account.delete.confirm')}
                </button>
              </div>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </>
  );
}
