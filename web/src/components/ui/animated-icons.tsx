import type { ReactNode } from "react";

// Account geometry adapted from the owner's DESIGN.md reference.
// Lock/Mail: AnimateIcons / Lucide, Avijit Dey, MIT.
// https://github.com/Avijit07x/animateicons
// Field animation controls: features/auth/animated-field.tsx. Navigation uses CSS.
function Icon({ children, kind }: { children: ReactNode; kind: string }) {
  return <span className={`animated-icon icon-${kind}`} aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{children}</svg></span>;
}
export function AccountIcon() {
  return <Icon kind="account"><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" /><circle cx="12" cy="7" r="4" /></Icon>;
}
export function LockIcon() {
  return <Icon kind="lock"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></Icon>;
}
export function MailIcon() {
  return <Icon kind="mail"><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-9 5.727a2 2 0 0 1-2 0L2 7" /></Icon>;
}
export function SendIcon() {
  return <Icon kind="send"><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></Icon>;
}
export function CheckIcon() {
  return <Icon kind="check"><path d="m5 12 4.2 4.2L19.5 6" /></Icon>;
}
export function EyeIcon({ hidden = false }: { hidden?: boolean }) {
  return <Icon kind={hidden ? "eye-off" : "eye"}>{hidden ? <><path d="m3 3 18 18" /><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" /><path d="M6.4 6.4C4.5 7.8 3.1 9.9 2 12c1.2 4.1 4.9 8 10 8 1.3 0 2.5-.3 3.6-.8" /><path d="M9.9 4.2A10.9 10.9 0 0 1 12 4c5.2 0 8.9 4.1 10 8a11.7 11.7 0 0 1-3.1 4.6" /></> : <><path d="M2 12s3.6-8 10-8 10 8 10 8-3.6 8-10 8S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>}</Icon>;
}
// House/User/ShieldUser: AnimateIcons / Lucide, Avijit Dey, MIT.
// Originals: docs/design/references/{house,user,shield-user}-icon.original.tsx
export function HouseIcon() {
  return <span className="animated-icon icon-house" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><g><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10" /><path d="M21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9" /><path className="house-door" d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" /></g></svg></span>;
}
export function UserIcon() {
  return <span className="animated-icon icon-user" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path className="user-body" d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle className="user-head" cx="12" cy="7" r="4" /></svg></span>;
}
export function ShieldUserIcon() {
  return <span className="animated-icon icon-shield-user" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path className="shield-outline" d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path className="shield-body" d="M6.376 18.91a6 6 0 0 1 11.249.003" /><circle className="shield-head" cx="12" cy="11" r="4" /></svg></span>;
}

// Blocks: AnimateIcons / Lucide, Avijit Dey, MIT.
// Original: docs/design/references/blocks-icon.original.tsx
// Equivalent CSS preserves its rotate/scale, line reveal and tile pulse without
// adding the original's unavailable motion dependency.
export function BlocksIcon() {
  return <span className="animated-icon icon-blocks" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 22V7a1 1 0 0 0-1-1H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5a1 1 0 0 0-1-1H2" /><rect x="14" y="2" width="8" height="8" rx="1" /></svg></span>;
}

// ComputerDesktop: Heroicons Animated, Aniket Pawar, MIT.
// Original: docs/design/references/computer-desktop-icon.original.tsx
export function ComputerDesktopIcon() {
  return <span className="animated-icon icon-computer-desktop" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path className="computer-screen" d="M21 5.25V12C21 13.2426 19.9926 14.25 18.75 14.25H5.25C4.00736 14.25 3 13.2426 3 12V5.25C3 4.00736 4.00736 3 5.25 3H18.75C19.9926 3 21 4.00736 21 5.25Z" /><path d="M9 17.25V18.2574C9 19.053 8.68393 19.8161 8.12132 20.3787L7.5 21H16.5L15.8787 20.3787C15.3161 19.8161 15 19.053 15 18.2574V17.25M21 5.25V15C21 16.2426 19.9926 17.25 18.75 17.25H5.25C4.00736 17.25 3 16.2426 3 15V5.25M21 5.25C21 4.00736 19.9926 3 18.75 3H5.25C4.00736 3 3 4.00736 3 5.25M21 5.25V12C21 13.2426 19.9926 14.25 18.75 14.25H5.25C4.00736 14.25 3 13.2426 3 12V5.25" /></svg></span>;
}
