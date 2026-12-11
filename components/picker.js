/* A type-to-search dropdown (the brainrot and mutation pickers).
   Props:
     label, placeholder
     chosen    the chosen item's name ('' for none)
     lead      { icon } or { color } shown inside the closed box, or null
     items     [{ key, name, meta?, metaColor?, right?, icon?, color?, pic?, hay }]
               pic: a style object for a sprite picture; hay: lower-case search text
     onChoose  function ( key )
     limit     how many to list before "Show all" (default 8; 0 = list them all)
   Holds its own state: open, the search text, "show all". Closes on a tap outside
   or Escape; Enter picks the top match. */
import { html } from 'ffb/ui';
import { useState, useRef, useEffect } from 'preact/hooks';

export function Chevron( { open } ) {
	return html`<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d=${ open ? 'M3 9l4-4 4 4' : 'M3 5l4 4 4-4' } fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>`;
}

// a brainrot picture from the sprite sheet, or "?" when there isn't one
export function Pic( { style, px } ) {
	if ( !style ) {
		return html`<span class="b-q" aria-hidden="true">?</span>`;
	}
	const size = px ? { display: 'block', width: px + 'px', height: px + 'px', flexShrink: 0 } : {};
	return html`<span class="b-pic ffb-sprite" aria-hidden="true" style=${ { ...size, ...style } }></span>`;
}

export function Picker( { id, label, placeholder, chosen, lead, items, onChoose, limit = 8 } ) {
	const [ open, setOpen ] = useState( false );
	const [ q, setQ ] = useState( '' );
	const [ all, setAll ] = useState( false );
	const box = useRef( null ), input = useRef( null );

	// close on a tap outside
	useEffect( () => {
		if ( !open ) {
			return;
		}
		const away = ( e ) => {
			if ( box.current && !box.current.contains( e.target ) ) {
				setOpen( false );
			}
		};
		document.addEventListener( 'pointerdown', away );
		return () => document.removeEventListener( 'pointerdown', away );
	}, [ open ] );

	const show = () => {
		setOpen( true );
		setQ( '' );
		setAll( false );
	};
	const choose = ( key ) => {
		setOpen( false );
		if ( input.current ) {
			input.current.blur();
		}
		onChoose( key );
	};
	const query = q.trim().toLowerCase();
	const hits = open ? items.filter( ( o ) => !query || o.hay.indexOf( query ) >= 0 ) : [];
	const shown = all || !limit ? hits : hits.slice( 0, limit );
	const withLead = !open && lead && ( lead.icon || lead.color );

	return html`<div class="b-span2" ref=${ box }>
		<div class=${ 'b-picker-box' + ( open ? ' b-open' : '' ) }>
			${ !open && lead && lead.icon ? html`<img class="b-picker-lead" src=${ lead.icon } alt="" referrerpolicy="no-referrer" />` :
				!open && lead && lead.color ? html`<span class="b-picker-swatch" style=${ { background: lead.color } }></span>` : null }
			<input id=${ id } ref=${ input } type="text" role="combobox" aria-expanded=${ open } aria-autocomplete="list" aria-label=${ label }
				placeholder=${ placeholder } autocomplete="off" value=${ open ? q : chosen }
				style=${ { paddingLeft: withLead ? '46px' : '12px' } }
				onFocus=${ () => {
					if ( !open ) {
						show();
					}
				} }
				onInput=${ ( e ) => {
					setOpen( true );
					setQ( e.currentTarget.value );
					setAll( false );
				} }
				onKeyDown=${ ( e ) => {
					if ( e.key === 'Escape' ) {
						setOpen( false );
						e.currentTarget.blur();
					} else if ( e.key === 'Enter' && hits.length ) {
						e.preventDefault();
						choose( hits[ 0 ].key );
					}
				} } />
			<button type="button" class="b-chev" aria-label=${ ( open ? 'Close ' : 'Open ' ) + label.toLowerCase() + ' list' }
				onClick=${ () => ( open ? setOpen( false ) : show() ) }><${ Chevron } open=${ open } /></button>
		</div>
		${ open && html`<div class=${ 'b-list' + ( limit ? '' : ' b-list-scroll' ) } role="listbox" aria-label=${ label }>
			${ shown.map( ( o ) => html`<button type="button" role="option" class="b-opt" key=${ o.key } aria-selected=${ o.name === chosen } onClick=${ () => choose( o.key ) }>
				${ o.icon ? html`<img class="b-opt-icon" src=${ o.icon } alt="" referrerpolicy="no-referrer" loading="lazy" />` :
					o.pic !== undefined ? html`<${ Pic } style=${ o.pic } px=${ 30 } />` :
					html`<span class="b-opt-sw" style=${ { background: o.color } }></span>` }
				<span class="b-opt-name"><b>${ o.name }</b>${ o.meta && html`<small style=${ { color: o.metaColor || 'var(--b-muted)' } }>${ o.meta }</small>` }</span>
				<span class="b-opt-right">${ o.right }</span>
			</button>` ) }
			${ !hits.length && html`<div class="b-none">No matches. Try part of the name.</div>` }
			${ shown.length < hits.length && html`<button type="button" class="b-more" onClick=${ () => setAll( true ) }>Show all ${ hits.length }</button>` }
		</div>` }
	</div>`;
}
