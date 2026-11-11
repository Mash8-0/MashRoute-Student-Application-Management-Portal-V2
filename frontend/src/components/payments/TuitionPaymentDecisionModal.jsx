import PaymentDialog from './PaymentDialog';
import { CheckCircle2, Clock3, Wallet } from 'lucide-react';
import { Button } from '../ui/button';

export default function TuitionPaymentDecisionModal({ application, onClose, onOpenPayment }) {
  return <PaymentDialog title="eVisa Approved Successfully" description={`${application.student?.fullName || 'Student'} · ${application.referenceNo}`} onClose={onClose}>
      <div className="space-y-5 p-6">
        <div className="flex gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4"><CheckCircle2 className="mt-0.5 h-5 w-5 flex-shrink-0 text-success" /><p className="text-sm">The eVisa has been uploaded successfully. Would you like to open the Tuition Fees payment and generate the Tuition Fees Folio now?</p></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Button className="h-auto py-4" onClick={onOpenPayment}><Wallet className="h-4 w-4" /> Open Tuition Fees Payment</Button>
          <Button variant="outline" className="h-auto py-4" onClick={onClose}><Clock3 className="h-4 w-4" /> Set Up Later</Button>
        </div>
        <p className="text-center text-xs text-muted-foreground">Payment creation and folio generation are completed from the student profile Payment tab.</p>
      </div>
  </PaymentDialog>;
}
