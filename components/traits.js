/* The trait grid: every trait, strongest first, with its name and multiplier.
   Props: traits [{ name, mult, icon }] (in the order to show), picked [names], max, onToggle( name ) */
import { html } from 'ffb/ui';

export function TraitGrid( { traits, picked, max, onToggle } ) {
	const full = picked.length >= max;
	return html`<fieldset class="b-traits-set">
		<legend><span class="b-label">Traits · pick up to ${ max }</span>
			<span style=${ { fontSize: '13px', fontWeight: 700, color: full ? '#f2c230' : 'var(--b-soft)' } }>${ picked.length }/${ max }</span></legend>
		<div class="b-trait-grid">
			${ traits.map( ( t ) => {
				const on = picked.indexOf( t.name ) >= 0, locked = !on && full;
				return html`<button type="button" class="b-trait" key=${ t.name } aria-pressed=${ on } aria-disabled=${ locked } title=${ t.name }
					aria-label=${ t.name + ' trait, times ' + t.mult + ( on ? ', picked' : '' ) + ( locked ? ', unpick one first' : '' ) }
					onClick=${ () => !locked && onToggle( t.name ) }>
					${ t.icon && html`<img src=${ t.icon } alt="" referrerpolicy="no-referrer" loading="lazy" />` }
					<span class="b-trait-name">${ t.name }</span><span class="b-trait-x">×${ t.mult }</span>
				</button>`;
			} ) }
		</div>
	</fieldset>`;
}
