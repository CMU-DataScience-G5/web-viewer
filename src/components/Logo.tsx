import mark from '../assets/brand/logo-mark.webp'

export const BRAND = 'Lordphone View'

const MARK_RATIO = 328 / 240 // width / height of logo-mark.webp

/** Brand mark: the illustration from the product logo, cut out for the dark UI. */
export default function Logo({ height = 40 }: { height?: number }) {
  return <img className="logo-mark" src={mark} alt="" width={Math.round(height * MARK_RATIO)} height={height} />
}

/** Product name set like the logo: "View" in the logo's blue. */
export function Wordmark() {
  return (
    <span className="wordmark">
      Lordphone <b>View</b>
    </span>
  )
}
