import { motion, useReducedMotion } from 'framer-motion';

export default function PageHeader({ title, description, actions, breadcrumbs, leading }) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative flex flex-col gap-3 border-b border-border pb-5 before:absolute before:bottom-0 before:left-0 before:h-[3px] before:w-12 before:rounded-full before:[background:var(--brand-gradient)] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-center gap-3">
        {leading}
        <div className="min-w-0">
          {breadcrumbs && (
            <p className="mb-1 text-xs text-muted-foreground">{breadcrumbs}</p>
          )}
          <h1 className="break-words text-xl font-bold tracking-tight text-foreground sm:text-2xl">{title}</h1>
          {description && (
            <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
          )}
        </div>
      </div>
      {actions && <div className="mt-2 flex flex-wrap items-center gap-2 sm:mt-0">{actions}</div>}
    </motion.div>
  );
}
