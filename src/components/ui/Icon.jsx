const paths = {
  login: <><path d="M10 17l5-5-5-5" /><path d="M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
  register: <><path d="M15 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M19 8v6M16 11h6" /></>,
  home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v12h14V9M9 21v-7h6v7" /></>,
  crops: <><path d="M12 21V9" /><path d="M12 13c-5 0-8-3-8-8 5 0 8 3 8 8Z" /><path d="M12 17c0-5 3-8 8-8 0 5-3 8-8 8Z" /></>,
  parcels: <><path d="m3 6 9-3 9 3-9 3-9-3Z" /><path d="m3 12 9 3 9-3M3 18l9 3 9-3" /><path d="M3 6v12M21 6v12" /></>,
  smartphone: <><rect x="6" y="2.5" width="12" height="19" rx="2.5" /><path d="M11 18.5h2" /></>,
  share: <><path d="M12 16V3" /><path d="m7 8 5-5 5 5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></>,
  close: <><path d="m6 6 12 12M18 6 6 18" /></>,
  sync: <><path d="M20 7v5h-5" /><path d="M4 17v-5h5" /><path d="M5.6 9A7 7 0 0 1 18 6l2 1M4 17l2 1a7 7 0 0 0 12.4-3" /></>,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.6 9a2.5 2.5 0 1 1 4.5 1.5c-1.2 1.4-2.1 1.5-2.1 3" /><path d="M12 17h.01" /></>,
  install: <><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 17v4h14v-4" /></>,
  logout: <><path d="m14 7 5 5-5 5" /><path d="M19 12H8" /><path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h7" /></>,
  menu: <><path d="M4 6h16M4 12h16M4 18h16" /><rect x="2.5" y="2.5" width="19" height="19" rx="3" /></>,
  panelClose: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M15 10l-2 2 2 2" /></>,
  panelOpen: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M14 10l2 2-2 2" /></>,
}

export default function Icon({ name, size = 20, className = '' }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
    >
      {paths[name]}
    </svg>
  )
}
