/* A section that slides open and closed (the beta's "Why?", "Upgrades and planning"
   and so on; beta.css styles it as .b-fold).
   Props:
     title     the heading on the button
     open      whether it starts open
     onToggle  function ( open )  to remember it; the fold opens and closes itself
     children  what's inside */
import { html } from 'ffb/ui';
import { useState } from 'preact/hooks';

export function Fold( { title, open, onToggle, children } ) {
	const [ on, setOn ] = useState( !!open );
	return html`<div class=${ 'b-fold' + ( on ? ' b-open' : '' ) }>
		<button type="button" class="b-fold-btn" aria-expanded=${ on } onClick=${ () => {
			setOn( !on );
			if ( onToggle ) {
				onToggle( !on );
			}
		} }>
			<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.5l6 4.5-6 4.5z" fill="#ffffff" /></svg><span>${ title }</span>
		</button>
		<div class="b-fold-body"><div class="b-fold-inner"><div class="b-fold-pad">${ children }</div></div></div>
	</div>`;
}
