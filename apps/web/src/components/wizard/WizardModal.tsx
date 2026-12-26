import Modal from '../Modal';
import WizardFrame, { type WizardFrameProps } from './WizardFrame';

interface WizardModalProps extends Omit<WizardFrameProps, 'header' | 'lead' | 'closeLabel'> {
  /** Room for two columns, such as a form beside a document preview. */
  wide?: boolean;
}

/** A guided flow in a centered dialog of its own (see `WizardFrame`). */
export default function WizardModal({ wide = false, ...frame }: WizardModalProps) {
  return (
    <Modal label={frame.title} onClose={frame.onClose} wide={wide}>
      <WizardFrame {...frame} />
    </Modal>
  );
}
