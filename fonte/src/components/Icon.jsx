import { ICON_PATHS } from './iconPaths.js';

// Mesmo HTML que a função icon() antiga gerava, agora como componente React.
export default function Icon({ name, size = 20, color }) {
  const paths = ICON_PATHS[name] || '';
  const style = { width: `${size}px`, height: `${size}px` };
  if (color) style.color = color;
  return (
    <span className="icon" style={style}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: paths }}
      />
    </span>
  );
}
