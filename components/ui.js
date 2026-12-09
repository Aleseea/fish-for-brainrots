/* Reel Value's Preact components: the shared toolkit.
   `html` is htm bound to Preact, so components are written as tagged templates
   (no build step, no JSX):  html`<${LevelBox} value=${lv} />`
   Every import uses a short name from the import map build.py writes into
   index.html ('preact', 'preact/hooks', 'htm', 'ffb/<file>'), so each file
   loads once, at its stamped version. */
import { h, render, Fragment } from 'preact';
import htm from 'htm';

export const html = htm.bind( h );
export { h, render, Fragment };
