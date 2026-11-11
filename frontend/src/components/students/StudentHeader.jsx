import { Link } from 'react-router-dom';
import { ArrowLeft, Pencil, Plus } from 'lucide-react';
import StudentAvatar from '../common/StudentAvatar';
import { Button } from '../ui/button';
import { studentUniqueId } from '../../lib/utils';

// Who the student is, at a glance, and the few things you can do with them. The name may be long (Bangla names often are), so it
// wraps instead of being cut off, and the actions drop below the name on a phone instead of squeezing it.
export const SOURCE_LABEL = {
  DIRECT_STUDENT: 'Direct / walk-in',
  REGISTERED_AGENT: 'Portal agent',
  MANAGED_AGENT: 'External agent',
  REFERRAL_PARTNER: 'Referral partner',
};

const Meta = ({ label, children }) => <div className="flex min-w-0 gap-1.5"><dt className="shrink-0 text-muted-foreground">{label}</dt><dd className="min-w-0 break-words font-medium text-foreground">{children}</dd></div>;

export default function StudentHeader({ student, documents, activeApplications, canEdit, deleteControl }) {
  const source = student.sourceAgent?.displayName || SOURCE_LABEL[student.sourceType] || 'Needs review';
  const counsellor = student.assignedStaff ? `${student.assignedStaff.firstName} ${student.assignedStaff.lastName}` : 'Unassigned';
  return <header className="space-y-4">
    <Link to="/students" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"><ArrowLeft size={14} aria-hidden="true" />All students</Link>
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 items-start gap-4">
        <StudentAvatar student={student} documents={documents} size="lg" className="shrink-0" />
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-xl font-bold leading-tight tracking-tight sm:text-2xl">{student.fullName}</h1>
          <p className="mt-1 inline-block max-w-full break-all rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary dark:text-indigo-200">{studentUniqueId(student)}</p>
          <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <Meta label="Passport">{student.passportNumber || 'Not recorded'}</Meta>
            <Meta label="Nationality">{student.nationality || 'Not recorded'}</Meta>
            <Meta label="Source">{source}</Meta>
            <Meta label="Counsellor">{counsellor}</Meta>
            <Meta label="Active applications">{activeApplications}</Meta>
          </dl>
        </div>
      </div>
      {canEdit && <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
        <Button asChild size="sm"><Link to={`/applications/new?studentId=${student.id}`}><Plus className="h-4 w-4" aria-hidden="true" />New application</Link></Button>
        <Button asChild variant="outline" size="sm"><Link to={`/students/${student.id}/edit`}><Pencil className="h-4 w-4" aria-hidden="true" />Edit profile</Link></Button>
        {deleteControl}
      </div>}
    </div>
  </header>;
}
