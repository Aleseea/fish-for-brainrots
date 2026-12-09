/* "Upgrades and planning": the brainrot's upgrade costs, the cost to reach a
   target evolution and level, and what an amount of cash buys.
   The page does the game maths; this holds the controls and their state.
   Props:
     rows        [[ label, value, note ]]  the fixed cost rows
     done        true when it's fully maxed (no target to pick)
     evo, level  where the brainrot is now;  maxLevel
     stages      every evolution stage [{ i, name, icon, mult }] (0 to the highest)
     reach       function ( targetEvo, targetLevel ) -> cost text
     units       [[ short, name, factor ]]  money units ('' = none)
     unit        the chosen unit's index;  onUnit( i )
     cashResult  function ( amount or null ) -> { text, color }
   cardId: the brainrot's id; another brainrot (or a new evolution or level) starts the target at "where it is". */
import { html, render } from 'ffb/ui';
import { useState, useRef, useEffect } from 'preact/hooks';
import { LevelBox } from 'ffb/level';
import { EvoButton, EvoList } from 'ffb/evo';
import { Chevron } from 'ffb/picker';

// "2.5" with the unit picked, or "2.5Qa" typed in full; null when it isn't a clear amount
export function parseCash( text, units, unit ) {
	const m = /^\s*\$?\s*([0-9]+(?:\.[0-9]+)?)\s*([a-z]*)\s*$/i.exec( text || '' );
	if ( !m ) {
		return null;
	}
	if ( !m[ 2 ] ) {
		return Number( m[ 1 ] ) * units[ unit ][ 2 ];
	}
	const u = units.find( ( x ) => x[ 0 ].toLowerCase() === m[ 2 ].toLowerCase() );
	return u ? Number( m[ 1 ] ) * u[ 2 ] : null;
}

function Target( { evo, level, maxLevel, stages, reach } ) {
	const [ tE, setTE ] = useState( evo );
	const [ tL, setTL ] = useState( level );
	const [ open, setOpen ] = useState( false );
	const minL = tE === evo ? level : 1;
	const L = Math.max( minL, tL );
	const there = tE === evo && L === level;
	return html`<div class="b-plan-sub"><b>Cost to reach</b>
		<div class="b-controls">
			<${ EvoButton } value=${ tE } stages=${ stages.filter( ( s ) => s.i >= evo ) } open=${ open } label="Target evolution" onToggle=${ () => setOpen( !open ) } />
			<${ LevelBox } id="b-tl-level" value=${ L } min=${ minL } max=${ maxLevel } label=${ 'Target level, ' + minL + ' to ' + maxLevel } onChange=${ setTL } />
			${ open && html`<${ EvoList } value=${ tE } stages=${ stages.filter( ( s ) => s.i >= evo ) } onChoose=${ ( i ) => {
				setOpen( false );
				setTE( i );
			} } />` }
		</div>
		<span class="b-plan-val" style=${ { color: there ? 'var(--b-muted)' : 'var(--b-good)' } }>${ there ? 'Already there' : reach( tE, L ) }</span>
	</div>`;
}

/* An amount of money and its unit: the box, the unit button and the grid of units, which
   opens over what's below and closes on a tap outside. Used by "What can my cash do?"
   here and "How long to earn" on My Brainrots.
   Props: id, label, text, onText( text ), units, unit, onUnit( i ) */
export function MoneyInput( { id, label, text, onText, units, unit, onUnit } ) {
	const [ open, setOpen ] = useState( false );
	const box = useRef( null );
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
	const u = units[ unit ];
	return html`<div class="b-cash-row" ref=${ box }>
		<input id=${ id } type="text" inputmode="decimal" autocomplete="off" placeholder="Amount, e.g. 2.5" aria-label=${ label } value=${ text } onInput=${ ( e ) => onText( e.currentTarget.value ) } />
		<button type="button" class="b-raise b-unit-btn" aria-haspopup="listbox" aria-expanded=${ open } aria-label=${ 'Money unit: ' + ( u[ 0 ] ? u[ 0 ] + ', ' + u[ 1 ] : 'none' ) }
			onClick=${ () => setOpen( !open ) }><span>${ u[ 0 ] || '—' }</span><${ Chevron } open=${ open } /></button>
		${ open && html`<div class="b-grid-list b-units-over" role="listbox" aria-label="Money units">
			${ units.map( ( x, i ) => html`<button type="button" role="option" class="b-tile" key=${ i } aria-selected=${ i === unit } onClick=${ () => {
				setOpen( false );
				onUnit( i );
			} }><b>${ x[ 0 ] || '—' }</b><small>${ x[ 1 ] }</small></button>` ) }
		</div>` }
	</div>`;
}

function Cash( { units, unit, onUnit, cashResult } ) {
	const [ text, setText ] = useState( '' );
	const res = !text.trim() ? { text: 'Type an amount and pick its unit, like 2.5 and Qa.', color: 'var(--b-muted)' } :
		parseCash( text, units, unit ) === null ? { text: 'That amount isn\'t clear. Type a number and pick its unit.', color: 'var(--b-orange)' } :
		cashResult( parseCash( text, units, unit ) );
	return html`<div class="b-plan-sub">
		<label for="b-cash">What can my cash do?</label>
		<${ MoneyInput } id="b-cash" label="Amount of cash" text=${ text } onText=${ setText } units=${ units } unit=${ unit } onUnit=${ onUnit } />
		<span style=${ { color: res.color } }>${ res.text }</span>
	</div>`;
}

export function UpgradePlan( { cardId, rows, done, evo, level, maxLevel, stages, reach, units, unit, onUnit, cashResult } ) {
	return html`<div class="b-plan">
		${ rows.map( ( r ) => html`<div class="b-plan-row"><span>${ r[ 0 ] }</span><span class="b-plan-val">${ r[ 1 ] }</span>${ r[ 2 ] && html`<span class="b-plan-note">${ r[ 2 ] }</span>` }</div>` ) }
		${ !done && html`<${ Target } key=${ cardId + '|' + evo + '|' + level } evo=${ evo } level=${ level } maxLevel=${ maxLevel } stages=${ stages } reach=${ reach } />` }
		<${ Cash } units=${ units } unit=${ unit } onUnit=${ onUnit } cashResult=${ cashResult } />
	</div>`;
}

// for plain (non-module) pages like beta.js: draw it into a node, updating in place
export function mountUpgradePlan( node, props ) {
	render( html`<${ UpgradePlan } ...${ props } />`, node );
}
