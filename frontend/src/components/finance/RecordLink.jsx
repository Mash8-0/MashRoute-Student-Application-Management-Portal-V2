import { Link } from 'react-router-dom';

// A real link (open in a new tab, copy the address, see where it goes) that, on an ordinary click, first remembers where the person
// was, so Back returns to the same row, scroll position and open panels. Modified clicks keep the browser's own behaviour.
export default function RecordLink({ to, onOpen, children, ...props }) {
  return <Link to={to} {...props} onClick={(event) => {
    props.onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onOpen();
  }}>{children}</Link>;
}
