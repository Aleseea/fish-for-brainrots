/* The evolution button and its list.
   stages: [{ i, name, icon, mult }] from the lowest allowed to the highest.
   EvoButton props: value, stages, open, label, onToggle
   EvoList props:   value, stages, onChoose( i )  (render it only while open) */
import { html } from 'ffb/ui';
import { Chevron } from 'ffb/picker';

function Face( { st } ) {
	return html`${ st && st.icon ? html`<img src=${ st.icon } alt="" referrerpolicy="no-referrer" />` :
		html`<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" style="flex-shrink: 0"><circle cx="16" cy="16" r="11" fill="none" stroke="#8a8a90" stroke-width="2" stroke-dasharray="4 3" /></svg>` }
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

export function EvoList( { value, stages, onChoose } ) {
	return html`<div class="b-span2"><div class="b-list" role="listbox" aria-label="Evolutions">
		${ stages.map( ( s ) => html`<button type="button" role="option" class="b-opt" key=${ s.i } aria-selected=${ s.i === value } onClick=${ () => onChoose( s.i ) }>
			${ s.icon ? html`<img class="b-opt-icon" src=${ s.icon } alt="" referrerpolicy="no-referrer" />` :
				html`<svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true" style="flex-shrink: 0"><circle cx="16" cy="16" r="11" fill="none" stroke="#8a8a90" stroke-width="2" stroke-dasharray="4 3" /></svg>` }
			<span class="b-opt-name"><b>${ s.name }</b></span><span class="b-opt-right">×${ s.mult }</span>
		</button>` ) }
	</div></div>`;
}
