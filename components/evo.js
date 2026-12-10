/* The evolution button and its list.
   stages: [{ i, name, icon, mult }] from the lowest allowed to the highest.
   EvoButton props: value, stages, open, label, onToggle
   EvoList props:   value, stages, onChoose( i )  (render it only while open) */
import { html } from 'ffb/ui';
import { Chevron } from 'ffb/picker';

// unevolved: a dotted circle where the picture would be
function Circle( { size } ) {
	return html`<svg width=${ size } height=${ size } viewBox="0 0 32 32" aria-hidden="true" style="flex-shrink: 0"><circle cx="16" cy="16" r="11" fill="none" stroke="#8a8a90" stroke-width="2" stroke-dasharray="4 3" /></svg>`;
}

function Face( { st } ) {
	return html`${ st && st.icon ? html`<img src=${ st.icon } alt="" referrerpolicy="no-referrer" />` : html`<${ Circle } size="32" />` }
		<span class="b-evo-text"><b>${ st && st.i ? 'Evo ' + st.i : 'None' }</b><small>×${ st ? st.mult : 1 }</small></span>`;
}

export function EvoButton( { value, stages, open, label, onToggle } ) {
	const st = stages.find( ( s ) => s.i === value ) || stages[ 0 ];
	if ( stages.length < 2 ) {
		return html`<div class="b-evo-fixed" role="img" aria-label=${ st.name }><${ Face } st=${ st } /></div>`;
	}
	return html`<button type="button" class="b-evo-btn" aria-haspopup="listbox" aria-expanded=${ open } aria-label=${ label + ': ' + st.name } title=${ st.name } onClick=${ onToggle }>
		<${ Face } st=${ st } /><span style="flex: 1"></span><${ Chevron } open=${ open } />
	</button>`;
}

// the open picker: a grid of each evolution's picture and multiplier (the "Evo 3" name is
// read out, not shown); unevolved gets the dotted circle so every tile lines up
export function EvoList( { value, stages, onChoose } ) {
	return html`<div class="b-span2"><div class="b-list b-evo-grid" role="listbox" aria-label="Evolutions">
		${ stages.map( ( s ) => html`<button type="button" role="option" class="b-evo-tile" key=${ s.i } aria-selected=${ s.i === value }
			aria-label=${ s.name + ', ×' + s.mult } title=${ s.name } onClick=${ () => onChoose( s.i ) }>
			${ s.icon ? html`<img src=${ s.icon } alt="" referrerpolicy="no-referrer" />` : html`<${ Circle } size="22" />` }
			<span>×${ s.mult }</span>
		</button>` ) }
	</div></div>`;
}
