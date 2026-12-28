/**
 * On a window this wide and this tall the sidebar is a column at the window's left edge, its full
 * height, in place of the header. 48rem is the 768px of a tablet held upright. The column does not
 * scroll, so it shows only where its rows fit: every link, every footer item and two channels take
 * about 729px, and 46rem is 736px, which the walk's minimum height step proves. A free channel's
 * "Upgrade" item beside two channels needs about 785px, more than this holds. The sidebar reads it
 * through matchMedia, and app.css writes it again for the column's rules, so change the two
 * together. Its own module, so the browser walk can import it without the browser's types.
 */
export const sidebarColumnQuery = '(min-width: 48rem) and (min-height: 46rem)'
