export function HeroArt(){
  return (
    <div className="hero-art" aria-hidden="true">
      <svg viewBox="0 0 320 280" role="presentation" focusable="false">
        <defs>
          <linearGradient id="ha-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#eef3e9"/><stop offset="1" stopColor="#e3eddd"/></linearGradient>
          <filter id="ha-sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="6" stdDeviation="7" floodColor="#18221d" floodOpacity=".14"/></filter>
        </defs>
        <circle cx="168" cy="140" r="124" fill="url(#ha-bg)"/>
        <circle cx="270" cy="46" r="9" fill="#ffd166"/>
        <circle cx="38" cy="200" r="6" fill="#2c5a40" opacity=".35"/>
        <path d="M44 70l4 9 9 4-9 4-4 9-4-9-9-4 9-4z" fill="#2c5a40" opacity=".5"/>
        <g transform="rotate(-4 150 130)" filter="url(#ha-sh)">
          <rect x="62" y="30" width="170" height="216" rx="16" fill="#fff" stroke="#d3ddd1" strokeWidth="1.5"/>
          <rect x="80" y="50" width="62" height="9" rx="4.5" fill="#18221d"/>
          <rect x="80" y="66" width="40" height="6" rx="3" fill="#c1d2c9"/>
          <g fontFamily="inherit" fontWeight="800" fontSize="13">
            <circle cx="92" cy="106" r="12" fill="#eef3e9"/><text x="92" y="111" textAnchor="middle" fill="#2c5a40">1</text>
            <rect x="113" y="99" width="74" height="7" rx="3.5" fill="#dde7db"/><rect x="113" y="112" width="48" height="6" rx="3" fill="#ebf0e7"/>
            <path d="M200 105l7 8 15-17" fill="none" stroke="#2f9e44" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round"/>
            <circle cx="92" cy="156" r="12" fill="#eef3e9"/><text x="92" y="161" textAnchor="middle" fill="#2c5a40">2</text>
            <rect x="113" y="149" width="74" height="7" rx="3.5" fill="#dde7db"/><rect x="113" y="162" width="56" height="6" rx="3" fill="#ebf0e7"/>
            <path d="M201 148l20 20M221 148l-20 20" fill="none" stroke="#d93a3a" strokeWidth="4.5" strokeLinecap="round"/>
            <circle cx="92" cy="206" r="12" fill="#eef3e9"/><text x="92" y="211" textAnchor="middle" fill="#2c5a40">3</text>
            <rect x="113" y="199" width="74" height="7" rx="3.5" fill="#dde7db"/><rect x="113" y="212" width="40" height="6" rx="3" fill="#ebf0e7"/>
            <path d="M200 205l7 8 15-17" fill="none" stroke="#2f9e44" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round"/>
          </g>
          <g>
            <text x="196" y="66" textAnchor="middle" fontFamily="inherit" fontWeight="800" fontSize="26" fill="#d93a3a">80</text>
            <path d="M166 54C164 38 192 32 214 38C236 44 232 70 206 74C184 78 160 72 166 58" fill="none" stroke="#d93a3a" strokeWidth="2.6" strokeLinecap="round"/>
          </g>
        </g>
        <g filter="url(#ha-sh)">
          <rect x="14" y="182" width="104" height="72" rx="14" fill="#fff" stroke="#d3ddd1" strokeWidth="1.5"/>
          <rect x="30" y="222" width="14" height="20" rx="4" fill="#a5cfba"/>
          <rect x="52" y="210" width="14" height="32" rx="4" fill="#67ad8a"/>
          <rect x="74" y="196" width="14" height="46" rx="4" fill="#2c5a40"/>
          <path d="M30 208l22-12 22-8 18-6" fill="none" stroke="#18221d" strokeWidth="2" strokeLinecap="round" strokeDasharray="1 5" opacity=".5"/>
        </g>
        <g filter="url(#ha-sh)">
          <rect x="226" y="148" width="86" height="88" rx="14" fill="#18221d"/>
          <rect x="226" y="148" width="86" height="88" rx="14" fill="#2c5a40" opacity=".0"/>
          <text x="269" y="186" textAnchor="middle" fontFamily="inherit" fontWeight="800" fontSize="30" fill="#ffd166">Q</text>
          <rect x="242" y="198" width="54" height="7" rx="3.5" fill="#fff" opacity=".85"/>
          <rect x="250" y="212" width="38" height="6" rx="3" fill="#fff" opacity=".45"/>
        </g>
        <g filter="url(#ha-sh)">
          <rect x="232" y="96" width="72" height="30" rx="15" fill="#2c5a40"/>
          <text x="268" y="116" textAnchor="middle" fontFamily="inherit" fontWeight="800" fontSize="14" fill="#fff">+20 XP</text>
        </g>
      </svg>
    </div>
  );
}

export function ToolIcon({name}){
  const f='currentColor';
  const shapes={
    quiz:<><rect x="4" y="3" width="12" height="17" rx="2.5" fill={f} fillOpacity=".3"/><path d="M7.5 8h5M7.5 12h3.5"/><path d="M18 11.5l1.3 3 3 1.3-3 1.3-1.3 3-1.3-3-3-1.3 3-1.3z" fill={f} stroke="none"/></>,
    solve:<><path d="M4.5 19.5l1-4.5L16 4.5l3.5 3.5L9 18.5z" fill={f} fillOpacity=".3"/><path d="M13.5 7l3.5 3.5"/><path d="M4 21.5h16"/></>,
    gradephoto:<><rect x="4" y="3" width="16" height="18" rx="2.5" fill={f} fillOpacity=".3"/><path d="M8 12.5l3 3 5-6.5" strokeWidth="2.6"/><path d="M8 18h5"/></>,
    book:<><path d="M2.8 5.6c3.2-1.4 6.2-1 9.2 1.2v13.2c-3-2.2-6-2.6-9.2-1.2z" fill={f} fillOpacity=".3"/><path d="M21.2 5.6c-3.2-1.4-6.2-1-9.2 1.2v13.2c3-2.2 6-2.6 9.2-1.2z" fill={f} fillOpacity=".3"/><path d="M6 10.5c1.2-.3 2.4-.2 3.4.3M6 14c1.2-.3 2.4-.2 3.4.3"/></>,
    cards:<><path d="M8 7.5V6.5A2.5 2.5 0 0 1 10.5 4h8A2.5 2.5 0 0 1 21 6.5v8a2.5 2.5 0 0 1-2.5 2.5H17"/><rect x="3" y="7.5" width="14" height="13" rx="2.5" fill={f} fillOpacity=".3"/><path d="M10 11l1.1 2.3 2.5.3-1.8 1.7.5 2.5-2.3-1.3-2.3 1.3.5-2.5-1.8-1.7 2.5-.3z" fill={f} stroke="none"/></>,
    wrong:<><rect x="3" y="3.5" width="18" height="5" rx="1.8" fill={f} fillOpacity=".3"/><path d="M4.5 8.5V19a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8.5"/><path d="M9.5 12.5l5 5M14.5 12.5l-5 5" strokeWidth="2.4"/></>
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{shapes[name]||shapes.book}</svg>;
}