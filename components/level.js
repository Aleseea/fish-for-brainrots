/* The level box: lowest / − / the number / + / highest.
   Props: id, value, min, max, label, onChange( level )
   Typing keeps a draft until it's a whole number in range, then reports it.
   It's a text field with the number keypad (a number field loses the caret
   when the page updates); tapping it selects the number so typing replaces it. */
import { html } from 'ffb/ui';
import { useState } from 'preact/hooks';

const arrowL = 'M4 5v14M20 12H9M14 7l-5 5 5 5', arrowR = 'M20 5v14M4 12h11M10 7l5 5-5 5';
function Ends( { d } ) {
	return html`<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d=${ d } fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" /></svg>`;
}

export function LevelBox( { id, value, min, max, label, onChange } ) {
	const [ draft, setDraft ] = useState( null );
	const atMin = value <= min, atMax = value >= max;
	const go = ( n ) => {
		setDraft( null );
		onChange( Math.min( max, Math.max( min, n ) ) );
	};
	const selectAll = ( el ) => {
		try {
			el.setSelectionRange( 0, el.value.length );
		} catch ( e ) {}
	};
	return html`<div class="b-level">
		<button type="button" class="b-step b-mm" aria-label=${ 'Lowest level (' + min + ')' } title=${ 'Min: level ' + min } aria-disabled=${ atMin } onClick=${ () => !atMin && go( min ) }><${ Ends } d=${ arrowL } /></button>
		<button type="button" class="b-step b-pm" aria-label="Level down" aria-disabled=${ atMin } onClick=${ () => !atMin && go( value - 1 ) }>−</button>
		<label for=${ id }>Lv</label>
		<input id=${ id } type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" enterkeyhint="done" aria-label=${ label }
			value=${ draft !== null ? draft : String( value ) }
			onFocus=${ ( e ) => {
				if ( draft !== null ) {
					return; // focus coming back mid-typing (the page moved this box): keep what's typed
				}
				const el = e.currentTarget;
				el.dataset.fresh = '1';
				setTimeout( () => selectAll( el ), 0 );
			} }
			onMouseUp=${ ( e ) => {
				if ( e.currentTarget.dataset.fresh ) {
					delete e.currentTarget.dataset.fresh;
					e.preventDefault();
					selectAll( e.currentTarget );
				}
			} }
			onTouchEnd=${ ( e ) => {
				if ( e.currentTarget.dataset.fresh ) {
					delete e.currentTarget.dataset.fresh;
					e.preventDefault();
					selectAll( e.currentTarget );
				}
			} }
			onInput=${ ( e ) => {
				const raw = e.currentTarget.value.replace( /\D/g, '' );
				if ( raw !== e.currentTarget.value ) {
					e.currentTarget.value = raw; // digits only
				}
				const n = Number( raw );
				setDraft( raw );
				if ( raw !== '' && n >= min && n <= max ) {
					onChange( n );
				}
			} }
			onBlur=${ ( e ) => {
				if ( e.currentTarget.isConnected ) {
					setDraft( null ); // leaving the box shows the level in use
				}
			} }
			onKeyDown=${ ( e ) => {
				if ( e.key === 'Enter' ) {
					e.currentTarget.blur();
				}
			} } />
		<button type="button" class="b-step b-pm" aria-label="Level up" aria-disabled=${ atMax } onClick=${ () => !atMax && go( value + 1 ) }>+</button>
		<button type="button" class="b-step b-mm" aria-label=${ 'Highest level (' + max + ')' } title=${ 'Max: level ' + max } aria-disabled=${ atMax } onClick=${ () => !atMax && go( max ) }><${ Ends } d=${ arrowR } /></button>
	</div>`;
}
