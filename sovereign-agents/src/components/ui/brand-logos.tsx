import type { CSSProperties } from "react";

/**
 * Inline brand marks for every supported network and wallet.
 *
 * The official SVG files live in public/logos and public/wallets and are
 * still served there for external references (APIs, metadata), but the UI
 * renders these components instead of <img src="...">. Inlining removes the
 * per-logo network request entirely, so logos can never break because of a
 * cache miss, extension, rate limit or CSP issue, and they scale with the
 * page with no layout shift.
 *
 * Every component renders a decorative (aria-hidden) SVG at size x size.
 * Gradient / clipPath ids are prefixed per logo so several can be inlined on
 * the same page without collisions.
 */
export interface LogoProps {
  size?: number;
  className?: string;
  style?: CSSProperties;
}

export const NETWORK_LOGO_COMPONENTS = {
  "sovereign-devnet": SovereignLogoSovereignDevnet,
  "ethereum": NetworkLogoEthereum,
  "base": NetworkLogoBase,
  "arbitrum": NetworkLogoArbitrum,
  "polygon": NetworkLogoPolygon,
  "starknet": NetworkLogoStarknet,
} as const;

export const WALLET_LOGO_COMPONENTS = {
  "metamask": WalletLogoMetamask,
  "coinbase": WalletLogoCoinbase,
  "base-account": WalletLogoBaseAccount,
  "walletconnect": WalletLogoWalletconnect,
  "rabby": WalletLogoRabby,
  "phantom": WalletLogoPhantom,
  "trust": WalletLogoTrust,
  "brave": WalletLogoBrave,
  "okx": WalletLogoOkx,
  "zerion": WalletLogoZerion,
  "rainbow": WalletLogoRainbow,
} as const;

export type NetworkLogoName = keyof typeof NETWORK_LOGO_COMPONENTS;
export type WalletLogoName = keyof typeof WALLET_LOGO_COMPONENTS;

function SovereignLogoSovereignDevnet({ size = 16, className, style }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <defs> <linearGradient id="sovereign-devnet-sd-g" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse"> <stop offset="0" stopColor="#2ee6a8"/> <stop offset="0.55" stopColor="#3fd9ff"/> <stop offset="1" stopColor="#8f7bff"/> </linearGradient> </defs> <circle cx="12" cy="12" r="9.5" fill="none" stroke="url(#sovereign-devnet-sd-g)" strokeWidth="2"/> <ellipse cx="12" cy="12" rx="9.5" ry="3.6" fill="none" stroke="#3fd9ff" strokeWidth="1.5" transform="rotate(-24 12 12)"/> <circle cx="12" cy="12" r="3.1" fill="url(#sovereign-devnet-sd-g)"/>
    </svg>
  );
}

function NetworkLogoEthereum({ size = 16, className, style }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <g fill="none"><path fill="#8ffcf3" d="M12 3v6.651l5.625 2.516z"/><path fill="#cabcf8" d="m12 3l-5.625 9.166L12 9.653z"/><path fill="#cba7f5" d="M12 16.478V21l5.625-7.784z"/><path fill="#74a0f3" d="M12 21v-4.522l-5.625-3.262z"/><path fill="#cba7f5" d="m12 15.43l5.625-3.263L12 9.652z"/><path fill="#74a0f3" d="M6.375 12.167L12 15.43V9.652z"/><path fill="#202699" fillRule="evenodd" d="m12 15.43l-5.625-3.263L12 3l5.624 9.166zm-5.252-3.528l5.161-8.41v6.114zm-.077.229l5.238-2.327v5.364zm5.418-2.327v5.364l5.234-3.037zm0-.198l5.161 2.296l-5.161-8.41z" clipRule="evenodd"/><path fill="#202699" fillRule="evenodd" d="m12 16.406l-5.625-3.195L12 21l5.624-7.79zm-4.995-2.633l4.904 2.79v4.005zm5.084 2.79v4.005l4.905-6.795z" clipRule="evenodd"/></g>
    </svg>
  );
}

function NetworkLogoBase({ size = 16, className, style }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 1280"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <defs> </defs> <path fill="#0052FF" d="M0,101.12c0-34.64,0-51.95,6.53-65.28,6.25-12.76,16.56-23.07,29.32-29.32C49.17,0,66.48,0,101.12,0h1077.76c34.63,0,51.96,0,65.28,6.53,12.75,6.25,23.06,16.56,29.32,29.32,6.52,13.32,6.52,30.64,6.52,65.28v1077.76c0,34.63,0,51.96-6.52,65.28-6.26,12.75-16.57,23.06-29.32,29.32-13.32,6.52-30.65,6.52-65.28,6.52H101.12c-34.64,0-51.95,0-65.28-6.52-12.76-6.26-23.07-16.57-29.32-29.32-6.53-13.32-6.53-30.65-6.53-65.28V101.12Z"/>
    </svg>
  );
}

function NetworkLogoArbitrum({ size = 16, className, style }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <g fill="none"><path fill="#213147" d="M4.515 8.471v7.056c0 .45.245.867.64 1.092l6.205 3.529a1.3 1.3 0 0 0 1.28 0l6.203-3.53c.396-.224.64-.64.64-1.09V8.47c0-.45-.244-.867-.64-1.091L12.64 3.85a1.3 1.3 0 0 0-1.28 0L5.155 7.38a1.25 1.25 0 0 0-.639 1.091"/><path fill="#12aaff" d="m13.353 13.368l-.885 2.39a.3.3 0 0 0 0 .205l1.523 4.112l1.76-1.001l-2.113-5.706a.152.152 0 0 0-.285 0m1.774-4.019a.152.152 0 0 0-.285 0l-.885 2.39a.3.3 0 0 0 0 .205l2.494 6.732l1.761-1.001z"/><path fill="#9dcced" d="M11.998 4.115a.3.3 0 0 1 .126.033l6.715 3.818a.25.25 0 0 1 .126.214v7.635c0 .089-.048.17-.126.214l-6.715 3.819a.25.25 0 0 1-.126.032a.3.3 0 0 1-.125-.032l-6.715-3.815a.25.25 0 0 1-.126-.215V8.182c0-.089.048-.17.126-.215l6.715-3.818a.26.26 0 0 1 .125-.034m0-1.115c-.238 0-.478.06-.692.183L4.593 7A1.36 1.36 0 0 0 3.9 8.182v7.635c0 .487.264.938.693 1.181l6.714 3.819a1.41 1.41 0 0 0 1.386 0l6.714-3.818a1.36 1.36 0 0 0 .693-1.182V8.182A1.36 1.36 0 0 0 19.407 7l-6.716-3.817A1.4 1.4 0 0 0 11.998 3"/><path fill="#213147" d="m7.559 18.685l.617-1.666l1.244 1.018l-1.163 1.046z"/><path fill="#fff" d="M11.433 7.635H9.731a.3.3 0 0 0-.285.197l-3.649 9.852l1.761 1.001l4.018-10.849a.15.15 0 0 0-.143-.2m2.979-.001h-1.703a.3.3 0 0 0-.284.197l-4.167 11.25l1.761 1l4.535-12.246a.15.15 0 0 0-.142-.2"/></g>
    </svg>
  );
}

function NetworkLogoPolygon({ size = 16, className, style }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <g fill="none"><path fill="url(#polygon-tokenBrandedPolygonPos0)" d="m16.85 15.574l4.743-2.706a.8.8 0 0 0 .407-.696V6.76a.8.8 0 0 0-.407-.697L16.85 3.357a.83.83 0 0 0-.814 0l-4.744 2.706a.8.8 0 0 0-.406.697v9.671l-3.327 1.897L4.23 16.43v-3.794l3.327-1.897l2.194 1.252V9.446l-1.787-1.02a.83.83 0 0 0-.814 0l-4.744 2.706A.8.8 0 0 0 2 11.83v5.412c0 .286.155.552.407.696l4.744 2.706a.83.83 0 0 0 .814 0l4.744-2.706a.8.8 0 0 0 .406-.696V7.569l.06-.033l3.266-1.863l3.327 1.896v3.795L16.44 13.26l-2.191-1.248v2.545l1.784 1.017a.83.83 0 0 0 .814 0z"/><defs><linearGradient id="polygon-tokenBrandedPolygonPos0" x1="1.935" x2="21.021" y1="17.771" y2="6.556" gradientUnits="userSpaceOnUse"><stop stopColor="#A726C1"/><stop offset=".88" stopColor="#803BDF"/><stop offset="1" stopColor="#7B3FE4"/></linearGradient></defs></g>
    </svg>
  );
}

function NetworkLogoStarknet({ size = 16, className, style }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" viewBox="0 0 158 158"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M2 78.9988C2 121.525 36.4731 155.998 78.9988 155.998C121.525 155.998 156 121.524 156 78.9988C156 36.4732 121.525 2 78.9988 2C36.4731 2 2 36.4731 2 78.9988Z" fill="#0C0C4F" stroke="url(#starknet-paint0_linear_1_36)" strokeWidth="4"/> <path fillRule="evenodd" clipRule="evenodd" d="M44.1542 60.3876L46.1043 54.3628C46.5007 53.1374 47.4678 52.1839 48.6977 51.8079L54.752 49.9461C55.59 49.6901 55.5968 48.5078 54.7656 48.2383L48.7385 46.2881C47.5154 45.8918 46.5618 44.9246 46.1836 43.6947L44.324 37.6405C44.0681 36.8047 42.8858 36.7956 42.6162 37.6291L40.6661 43.654C40.2697 44.877 39.3026 45.8306 38.0727 46.2089L32.0184 48.0684C31.1804 48.3266 31.1713 49.5067 32.0048 49.7762L38.0319 51.7263C39.255 52.1227 40.2086 53.0921 40.5868 54.322L42.4464 60.374C42.7023 61.212 43.8846 61.2211 44.1542 60.3876Z" fill="#FAFAFA"/> <path fillRule="evenodd" clipRule="evenodd" d="M139.848 56.881C137.352 54.09 133.457 52.5186 129.67 51.8742C125.853 51.2553 121.85 51.3127 118.082 51.9822C110.457 53.272 103.53 56.4292 97.4881 60.3241C94.3506 62.2356 91.675 64.4474 88.903 66.7C87.5674 67.8392 86.3497 69.0524 85.0815 70.2482L81.6163 73.696C77.851 77.6317 74.1398 81.2165 70.549 84.1878C66.9437 87.1454 63.573 89.3917 60.2512 90.9604C56.9315 92.5372 53.3794 93.4645 48.7495 93.6129C44.1603 93.7748 38.7307 92.9465 32.9229 91.5794C27.0839 90.2183 20.9523 88.2782 14.1004 86.6088C16.4912 93.2414 20.0914 99.1027 24.7137 104.461C29.3902 109.726 35.2297 114.524 42.7314 117.68C50.1247 120.906 59.4157 122.064 68.1031 120.317C76.8135 118.64 84.4573 114.61 90.6359 109.948C96.8304 105.239 101.842 99.8748 106.067 94.298C107.233 92.7572 107.85 91.8949 108.694 90.6906L111.027 87.2351C112.648 85.0977 114.124 82.6641 115.728 80.5464C118.874 76.1112 121.976 71.6811 125.58 67.5997C127.394 65.5296 129.307 63.5495 131.565 61.6466C132.691 60.7178 133.908 59.8088 135.256 58.99C136.624 58.1068 138.069 57.4155 139.848 56.881Z" fill="url(#starknet-paint1_linear_1_36)"/> <path fillRule="evenodd" clipRule="evenodd" d="M139.848 56.8808C137.167 50.1148 132.182 44.4194 125.491 40.2167C118.841 36.0601 109.605 33.9389 100.452 35.7471C95.9307 36.6216 91.5501 38.3052 87.7059 40.5472C83.8791 42.7803 80.4499 45.4685 77.4812 48.3524C75.9992 49.7992 74.654 51.3084 73.3176 52.8262L69.8538 57.2423L64.5039 64.3512C57.6836 73.4976 50.3391 84.2166 38.2863 87.3927C26.454 90.5108 21.3221 87.7493 14.1004 86.6085C15.4209 90.0176 17.0565 93.3284 19.2739 96.2409C21.45 99.2124 24.0204 102.003 27.216 104.396C28.8309 105.545 30.5359 106.679 32.4295 107.641C34.3146 108.57 36.3474 109.388 38.5172 110.003C42.8332 111.186 47.6923 111.601 52.397 110.964C57.1039 110.336 61.6029 108.845 65.5355 106.864C69.4971 104.901 72.9481 102.511 76.0296 99.9891C82.1551 94.9021 86.9197 89.2815 90.9444 83.6C92.9688 80.7594 94.8064 77.8652 96.5059 74.9702L98.5062 71.5236C99.1177 70.5161 99.7362 69.5024 100.364 68.5584C102.899 64.7654 105.378 61.7241 108.389 59.4413C111.358 57.0995 115.493 55.3693 121.018 54.9674C126.52 54.5606 132.872 55.312 139.848 56.8808Z" fill="#FAFAFA"/> <path fillRule="evenodd" clipRule="evenodd" d="M110.081 113.097C110.081 118.067 114.112 122.097 119.081 122.097C124.051 122.097 128.076 118.067 128.076 113.097C128.076 108.128 124.051 104.097 119.081 104.097C114.112 104.097 110.081 108.128 110.081 113.097Z" fill="url(#starknet-paint2_linear_1_36)"/> <defs> <linearGradient id="starknet-paint0_linear_1_36" x1="149.5" y1="40.5" x2="6.10828" y2="67.1069" gradientUnits="userSpaceOnUse"> <stop stopColor="#EC796B"/> <stop offset="1" stopColor="#E175B1"/> </linearGradient> <linearGradient id="starknet-paint1_linear_1_36" x1="139.176" y1="54.507" x2="28.5" y2="116.002" gradientUnits="userSpaceOnUse"> <stop stopColor="#EC796B"/> <stop offset="1" stopColor="#E175B1"/> </linearGradient> <linearGradient id="starknet-paint2_linear_1_36" x1="128.07" y1="106.784" x2="110.069" y2="108.688" gradientUnits="userSpaceOnUse"> <stop stopColor="#EC796B"/> <stop offset="1" stopColor="#E175B1"/> </linearGradient> </defs>
    </svg>
  );
}

function WalletLogoMetamask({ size = 16, className, style }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <path fill="#fff" d="M0 0h28v28H0z"/><g clipPath="url(#metamask-a)"><path fill="#ff5c16" d="m24.024 23.824-4.846-1.434-3.655 2.172-2.55-.001-3.656-2.171-4.844 1.434L3 18.88l1.473-5.488L3 8.751 4.473 3l7.569 4.496h4.413L24.024 3l1.473 5.751-1.473 4.64 1.473 5.488z"/><path fill="#ff5c16" d="m4.474 3 7.57 4.499-.302 3.087zm4.844 15.881 3.33 2.522-3.33.987zm3.064-4.17-.64-4.123-4.097 2.804h-.002v.001l.013 2.886 1.661-1.567zM24.024 3l-7.57 4.499.3 3.087zM19.18 18.881l-3.33 2.522 3.33.987zm1.674-5.488v-.002zl-4.097-2.804-.64 4.124h3.064l1.662 1.567z"/><path fill="#e34807" d="m9.317 22.39-4.844 1.434L3 18.881h6.317zm3.064-7.68.925 5.962-1.282-3.315-4.37-1.078 1.662-1.568zm6.799 7.68 4.844 1.434 1.473-4.943H19.18zm-3.064-7.68-.925 5.962 1.282-3.315 4.37-1.078-1.663-1.568z"/><path fill="#ff8d5d" d="m3 18.88 1.473-5.489h3.169l.012 2.887 4.37 1.078 1.282 3.314-.659.73-3.33-2.522H3zm22.497 0-1.473-5.489h-3.17l-.01 2.887-4.371 1.078-1.282 3.314.659.73 3.33-2.522h6.317zM16.455 7.495h-4.413l-.3 3.087 1.565 10.084h1.884l1.565-10.084z"/><path fill="#661800" d="M4.473 3 3 8.751l1.473 4.64h3.169l4.1-2.805zm6.992 12.908H10.03l-.781.761 2.776.685-.56-1.447M24.024 3l1.473 5.751-1.473 4.64h-3.17l-4.098-2.805zm-6.99 12.908h1.437l.782.762-2.78.686.56-1.45zm-1.512 6.687.328-1.193-.66-.73h-1.885l-.659.73.327 1.192"/><path fill="#c0c4cd" d="M15.522 22.594v1.969h-2.548v-1.969z"/><path fill="#e7ebf6" d="m9.318 22.388 3.658 2.174v-1.969l-.328-1.192zm9.862 0-3.658 2.174v-1.969l.328-1.192z"/></g><defs><clipPath id="metamask-a"><path fill="#fff" d="M3 3h22.5v21.563H3z"/></clipPath></defs>
    </svg>
  );
}

function WalletLogoCoinbase({ size = 16, className, style }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="28" height="28" fill="#2C5FF6"/> <path fillRule="evenodd" clipRule="evenodd" d="M14 23.8C19.4124 23.8 23.8 19.4124 23.8 14C23.8 8.58761 19.4124 4.2 14 4.2C8.58761 4.2 4.2 8.58761 4.2 14C4.2 19.4124 8.58761 23.8 14 23.8ZM11.55 10.8C11.1358 10.8 10.8 11.1358 10.8 11.55V16.45C10.8 16.8642 11.1358 17.2 11.55 17.2H16.45C16.8642 17.2 17.2 16.8642 17.2 16.45V11.55C17.2 11.1358 16.8642 10.8 16.45 10.8H11.55Z" fill="white"/>
    </svg>
  );
}

function WalletLogoBaseAccount({ size = 16, className, style }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M0 7.584C0 4.98628 0 3.68742 0.489468 2.68829C0.958114 1.73167 1.73167 0.958114 2.68829 0.489468C3.68742 0 4.98628 0 7.584 0H88.416C91.0137 0 92.3126 0 93.3117 0.489468C94.2683 0.958114 95.0419 1.73167 95.5105 2.68829C96 3.68742 96 4.98628 96 7.584V88.416C96 91.0137 96 92.3126 95.5105 93.3117C95.0419 94.2683 94.2683 95.0419 93.3117 95.5105C92.3126 96 91.0137 96 88.416 96H7.584C4.98628 96 3.68742 96 2.68829 95.5105C1.73167 95.0419 0.958114 94.2683 0.489468 93.3117C0 92.3126 0 91.0137 0 88.416V7.584Z" fill="#0000FF"/>
    </svg>
  );
}

function WalletLogoWalletconnect({ size = 16, className, style }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="28" height="28" fill="#3B99FC"/> <path d="M8.38969 10.3739C11.4882 7.27538 16.5118 7.27538 19.6103 10.3739L19.9832 10.7468C20.1382 10.9017 20.1382 11.1529 19.9832 11.3078L18.7076 12.5835C18.6301 12.6609 18.5045 12.6609 18.4271 12.5835L17.9139 12.0703C15.7523 9.9087 12.2477 9.9087 10.0861 12.0703L9.53655 12.6198C9.45909 12.6973 9.3335 12.6973 9.25604 12.6198L7.98039 11.3442C7.82547 11.1893 7.82547 10.9381 7.98039 10.7832L8.38969 10.3739ZM22.2485 13.012L23.3838 14.1474C23.5387 14.3023 23.5387 14.5535 23.3838 14.7084L18.2645 19.8277C18.1096 19.9827 17.8584 19.9827 17.7035 19.8277C17.7035 19.8277 17.7035 19.8277 17.7035 19.8277L14.0702 16.1944C14.0314 16.1557 13.9686 16.1557 13.9299 16.1944C13.9299 16.1944 13.9299 16.1944 13.9299 16.1944L10.2966 19.8277C10.1417 19.9827 9.89053 19.9827 9.73561 19.8278C9.7356 19.8278 9.7356 19.8277 9.7356 19.8277L4.61619 14.7083C4.46127 14.5534 4.46127 14.3022 4.61619 14.1473L5.75152 13.012C5.90645 12.857 6.15763 12.857 6.31255 13.012L9.94595 16.6454C9.98468 16.6841 10.0475 16.6841 10.0862 16.6454C10.0862 16.6454 10.0862 16.6454 10.0862 16.6454L13.7194 13.012C13.8743 12.857 14.1255 12.857 14.2805 13.012C14.2805 13.012 14.2805 13.012 14.2805 13.012L17.9139 16.6454C17.9526 16.6841 18.0154 16.6841 18.0541 16.6454L21.6874 13.012C21.8424 12.8571 22.0936 12.8571 22.2485 13.012Z" fill="white"/>
    </svg>
  );
}

function WalletLogoRabby({ size = 16, className, style }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <g clipPath="url(#rabby-a)"><path fill="#8697FF" d="M28 0H0v28h28V0Z"/><path fill="url(#rabby-b)" d="M22.54 15.078c.677-1.514-2.673-5.744-5.874-7.506-2.017-1.365-4.12-1.178-4.545-.579-.935 1.316 3.094 2.43 5.788 3.731-.58.252-1.125.703-1.446 1.28-1.004-1.096-3.209-2.04-5.796-1.28-1.743.513-3.191 1.721-3.751 3.546a1.097 1.097 0 1 0-.445 2.1c.112 0 .463-.075.463-.075l5.612.041c-2.244 3.56-4.018 4.081-4.018 4.698s1.697.45 2.335.22c3.05-1.1 6.327-4.531 6.89-5.519 2.36.295 4.345.33 4.786-.657Z"/><path fill="url(#rabby-c)" fillRule="evenodd" d="m17.885 10.713.025.01c.125-.049.105-.233.07-.378-.078-.333-1.438-1.676-2.715-2.277-1.743-.82-3.025-.777-3.212-.398.356.726 1.998 1.408 3.714 2.12.723.3 1.46.606 2.118.923Z" clipRule="evenodd"/><path fill="url(#rabby-d)" fillRule="evenodd" d="M15.701 18.036a10.296 10.296 0 0 0-1.2-.37c.482-.862.583-2.138.128-2.945-.639-1.133-1.44-1.736-3.304-1.736-1.024 0-3.783.346-3.832 2.648-.005.242 0 .464.017.667l5.036.037a17.264 17.264 0 0 1-1.871 2.483c.669.172 1.221.316 1.728.448.48.125.92.24 1.38.357a21.003 21.003 0 0 0 1.918-1.59Z" clipRule="evenodd"/><path fill="url(#rabby-e)" d="M6.848 16.063c.206 1.75 1.2 2.435 3.232 2.638 2.032.203 3.197.067 4.749.208 1.296.118 2.453.778 2.882.55.386-.205.17-.947-.347-1.423-.67-.617-1.597-1.046-3.229-1.199.325-.89.234-2.138-.27-2.817-.731-.982-2.079-1.426-3.785-1.232-1.782.202-3.49 1.08-3.232 3.275Z"/></g><defs><linearGradient id="rabby-b" x1="10.464" x2="22.394" y1="13.737" y2="17.12" gradientUnits="userSpaceOnUse"><stop stopColor="#fff"/><stop offset="1" stopColor="#fff"/></linearGradient><linearGradient id="rabby-c" x1="20.386" x2="11.779" y1="13.509" y2="4.879" gradientUnits="userSpaceOnUse"><stop stopColor="#7258DC"/><stop offset="1" stopColor="#797DEA" stopOpacity="0"/></linearGradient><linearGradient id="rabby-d" x1="15.94" x2="7.673" y1="18.337" y2="13.584" gradientUnits="userSpaceOnUse"><stop stopColor="#7461EA"/><stop offset="1" stopColor="#BFC2FF" stopOpacity="0"/></linearGradient><linearGradient id="rabby-e" x1="11.177" x2="16.765" y1="13.648" y2="20.749" gradientUnits="userSpaceOnUse"><stop stopColor="#fff"/><stop offset=".984" stopColor="#D5CEFF"/></linearGradient><clipPath id="rabby-a"><path fill="#fff" d="M0 0h28v28H0z"/></clipPath></defs>
    </svg>
  );
}

function WalletLogoPhantom({ size = 16, className, style }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <g clipPath="url(#phantom-a)"><path fill="#AB9FF2" d="M28 0H0v28h28V0Z"/><path fill="#FFFDF8" fillRule="evenodd" d="M12.063 18.128c-1.173 1.796-3.137 4.07-5.75 4.07-1.236 0-2.424-.51-2.424-2.719 0-5.627 7.682-14.337 14.81-14.337 4.056 0 5.671 2.813 5.671 6.008 0 4.101-2.66 8.79-5.306 8.79-.84 0-1.252-.46-1.252-1.192 0-.19.032-.397.095-.62-.902 1.542-2.645 2.973-4.276 2.973-1.188 0-1.79-.747-1.79-1.797 0-.381.079-.778.222-1.176Zm9.63-7.089c0 .931-.549 1.397-1.163 1.397-.624 0-1.164-.466-1.164-1.397 0-.93.54-1.396 1.164-1.396.614 0 1.164.465 1.164 1.396Zm-3.49 0c0 .931-.55 1.397-1.164 1.397-.624 0-1.164-.466-1.164-1.397 0-.93.54-1.396 1.164-1.396.614 0 1.164.465 1.164 1.396Z" clipRule="evenodd"/></g><defs><clipPath id="phantom-a"><path fill="#fff" d="M0 0h28v28H0z"/></clipPath></defs>
    </svg>
  );
}

function WalletLogoTrust({ size = 16, className, style }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <path fill="#fff" d="M0 0h28v28H0z"/><path fill="#0500FF" d="M6 7.583 13.53 5v17.882C8.15 20.498 6 15.928 6 13.345V7.583Z"/><path fill="url(#trust-a)" d="M22 7.583 13.53 5v17.882c6.05-2.384 8.47-6.954 8.47-9.537V7.583Z"/><defs><linearGradient id="trust-a" x1="19.768" x2="14.072" y1="3.753" y2="22.853" gradientUnits="userSpaceOnUse"><stop offset=".02" stopColor="#00F"/><stop offset=".08" stopColor="#0094FF"/><stop offset=".16" stopColor="#48FF91"/><stop offset=".42" stopColor="#0094FF"/><stop offset=".68" stopColor="#0038FF"/><stop offset=".9" stopColor="#0500FF"/></linearGradient></defs>
    </svg>
  );
}

function WalletLogoBrave({ size = 16, className, style }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" viewBox="-100 -100 2970 2970"
      width={size}
      height={size}
      className={className}
      style={{ backgroundColor: "white", ...style }}
      aria-hidden="true"
      focusable="false"
    >
      <linearGradient id="brave-a" y1="51%" y2="51%"><stop offset=".4" stopColor="#f50"/><stop offset=".6" stopColor="#ff2000"/></linearGradient><linearGradient id="brave-b" x1="2%" y1="51%" y2="51%"><stop offset="0" stopColor="#ff452a"/><stop offset="1" stopColor="#ff2000"/></linearGradient><path fill="url(#brave-a)" d="m2395 723 60-147-170-176c-92-92-288-38-288-38l-222-252H992L769 363s-196-53-288 37L311 575l60 147-75 218 250 953c52 204 87 283 234 387l457 310c44 27 98 74 147 74s103-47 147-74l457-310c147-104 182-183 234-387l250-953z"/><path fill="#fff" d="M1935 524s287 347 287 420c0 75-36 94-72 133l-215 230c-20 20-63 54-38 113 25 60 60 134 20 210-40 77-110 128-155 120a820 820 0 0 1-190-90c-38-25-160-126-160-165s126-110 150-124c23-16 130-78 132-102s2-30-30-90-88-140-80-192c10-52 100-80 167-105l207-78c16-8 12-15-36-20-48-4-183-22-244-5s-163 43-173 57c-8 14-16 14-7 62l58 315c4 40 12 67-30 77-44 10-117 27-142 27s-99-17-142-27-35-37-30-77c4-40 48-268 57-315 10-48 1-48-7-62-10-14-113-40-174-57-60-17-196 1-244 6-48 4-52 10-36 20l207 77c66 25 158 53 167 105 10 53-47 132-80 192s-32 66-30 90 110 86 132 102c24 15 150 85 150 124s-119 140-159 165a820 820 0 0 1-190 90c-45 8-115-43-156-120-40-76-4-150 20-210 25-60-17-92-38-113l-215-230c-35-37-71-57-71-131s287-420 287-420l273 44c32 0 103-27 168-50 65-20 110-22 110-22s44 0 110 22 136 50 168 50c33 0 275-47 275-47zm-215 1328c18 10 7 32-10 44l-254 198c-20 20-52 50-73 50s-52-30-73-50a13200 13200 0 0 0-255-198c-16-12-27-33-10-44l150-80a870 870 0 0 1 188-73c15 0 110 34 187 73l150 80z"/><path fill="url(#brave-b)" d="m1999 363-224-253H992L769 363s-196-53-288 37c0 0 260-23 350 123l276 47c32 0 103-27 168-50 65-20 110-22 110-22s44 0 110 22 136 50 168 50c33 0 275-47 275-47 90-146 350-123 350-123-92-92-288-38-288-38"/>
    </svg>
  );
}

function WalletLogoOkx({ size = 16, className, style }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <path fill="#000" d="M0 0h28v28H0z"/><path fill="#fff" fillRule="evenodd" d="M10.819 5.556H5.93a.376.376 0 0 0-.375.375v4.888c0 .207.168.375.375.375h4.888a.376.376 0 0 0 .375-.376V5.932a.376.376 0 0 0-.376-.375Zm5.64 5.638h-4.886a.376.376 0 0 0-.376.376v4.887c0 .208.168.376.376.376h4.887a.376.376 0 0 0 .376-.375V11.57a.376.376 0 0 0-.376-.377Zm.75-5.638h4.887c.208 0 .376.168.376.375v4.888a.376.376 0 0 1-.376.375H17.21a.376.376 0 0 1-.376-.376V5.933c0-.208.169-.376.376-.376Zm-6.39 11.277H5.93a.376.376 0 0 0-.375.376v4.887c0 .208.168.376.375.376h4.888a.376.376 0 0 0 .375-.376V17.21a.376.376 0 0 0-.376-.376Zm6.39 0h4.887c.208 0 .376.169.376.376v4.887a.376.376 0 0 1-.376.376H17.21a.376.376 0 0 1-.376-.376V17.21c0-.207.169-.376.376-.376Z" clipRule="evenodd"/>
    </svg>
  );
}

function WalletLogoZerion({ size = 16, className, style }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <path fill="#2962EF" d="M0 0h28v28H0z"/><path fill="#fff" d="M6.073 7c-.48 0-.665.593-.262.841l10.073 6.074a.577.577 0 0 0 .758-.139l4.43-5.814c.3-.404-.004-.962-.525-.962H6.073ZM21.904 21c.48 0 .67-.596.267-.844l-10.075-6.073a.569.569 0 0 0-.751.146l-4.437 5.813c-.301.404.012.958.534.958h14.462Z"/>
    </svg>
  );
}

function WalletLogoRainbow({ size = 16, className, style }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="120" height="120" fill="url(#rainbow-paint0_linear_62_329)"/> <path d="M20 38H26C56.9279 38 82 63.0721 82 94V100H94C97.3137 100 100 97.3137 100 94C100 53.1309 66.8691 20 26 20C22.6863 20 20 22.6863 20 26V38Z" fill="url(#rainbow-paint1_radial_62_329)"/> <path d="M84 94H100C100 97.3137 97.3137 100 94 100H84V94Z" fill="url(#rainbow-paint2_linear_62_329)"/> <path d="M26 20L26 36H20L20 26C20 22.6863 22.6863 20 26 20Z" fill="url(#rainbow-paint3_linear_62_329)"/> <path d="M20 36H26C58.0325 36 84 61.9675 84 94V100H66V94C66 71.9086 48.0914 54 26 54H20V36Z" fill="url(#rainbow-paint4_radial_62_329)"/> <path d="M68 94H84V100H68V94Z" fill="url(#rainbow-paint5_linear_62_329)"/> <path d="M20 52L20 36L26 36L26 52H20Z" fill="url(#rainbow-paint6_linear_62_329)"/> <path d="M20 62C20 65.3137 22.6863 68 26 68C40.3594 68 52 79.6406 52 94C52 97.3137 54.6863 100 58 100H68V94C68 70.804 49.196 52 26 52H20V62Z" fill="url(#rainbow-paint7_radial_62_329)"/> <path d="M52 94H68V100H58C54.6863 100 52 97.3137 52 94Z" fill="url(#rainbow-paint8_radial_62_329)"/> <path d="M26 68C22.6863 68 20 65.3137 20 62L20 52L26 52L26 68Z" fill="url(#rainbow-paint9_radial_62_329)"/> <defs> <linearGradient id="rainbow-paint0_linear_62_329" x1="60" y1="0" x2="60" y2="120" gradientUnits="userSpaceOnUse"> <stop stopColor="#174299"/> <stop offset="1" stopColor="#001E59"/> </linearGradient> <radialGradient id="rainbow-paint1_radial_62_329" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(26 94) rotate(-90) scale(74)"> <stop offset="0.770277" stopColor="#FF4000"/> <stop offset="1" stopColor="#8754C9"/> </radialGradient> <linearGradient id="rainbow-paint2_linear_62_329" x1="83" y1="97" x2="100" y2="97" gradientUnits="userSpaceOnUse"> <stop stopColor="#FF4000"/> <stop offset="1" stopColor="#8754C9"/> </linearGradient> <linearGradient id="rainbow-paint3_linear_62_329" x1="23" y1="20" x2="23" y2="37" gradientUnits="userSpaceOnUse"> <stop stopColor="#8754C9"/> <stop offset="1" stopColor="#FF4000"/> </linearGradient> <radialGradient id="rainbow-paint4_radial_62_329" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(26 94) rotate(-90) scale(58)"> <stop offset="0.723929" stopColor="#FFF700"/> <stop offset="1" stopColor="#FF9901"/> </radialGradient> <linearGradient id="rainbow-paint5_linear_62_329" x1="68" y1="97" x2="84" y2="97" gradientUnits="userSpaceOnUse"> <stop stopColor="#FFF700"/> <stop offset="1" stopColor="#FF9901"/> </linearGradient> <linearGradient id="rainbow-paint6_linear_62_329" x1="23" y1="52" x2="23" y2="36" gradientUnits="userSpaceOnUse"> <stop stopColor="#FFF700"/> <stop offset="1" stopColor="#FF9901"/> </linearGradient> <radialGradient id="rainbow-paint7_radial_62_329" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(26 94) rotate(-90) scale(42)"> <stop offset="0.59513" stopColor="#00AAFF"/> <stop offset="1" stopColor="#01DA40"/> </radialGradient> <radialGradient id="rainbow-paint8_radial_62_329" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(51 97) scale(17 45.3333)"> <stop stopColor="#00AAFF"/> <stop offset="1" stopColor="#01DA40"/> </radialGradient> <radialGradient id="rainbow-paint9_radial_62_329" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(23 69) rotate(-90) scale(17 322.37)"> <stop stopColor="#00AAFF"/> <stop offset="1" stopColor="#01DA40"/> </radialGradient> </defs>
    </svg>
  );
}

/** Render a network logo by its /logos/<name>.svg path or bare name. */
export function NetworkBrandLogo({ name, size = 16, className, style }: LogoProps & { name: string }) {
  const key = name.replace(/^.*\//, "").replace(/\.svg$/, "");
  const Comp = NETWORK_LOGO_COMPONENTS[key as NetworkLogoName];
  return Comp ? <Comp size={size} className={className} style={style} /> : null;
}

/** Render a wallet logo by its /wallets/<name>.svg path or bare name. */
export function WalletBrandLogo({ name, size = 28, className, style }: LogoProps & { name: string }) {
  const key = name.replace(/^.*\//, "").replace(/\.svg$/, "");
  const Comp = WALLET_LOGO_COMPONENTS[key as WalletLogoName];
  return Comp ? <Comp size={size} className={className} style={style} /> : null;
}
