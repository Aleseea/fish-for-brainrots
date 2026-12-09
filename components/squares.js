/* The brainrot squares along the top: one row normally, or "I give", "I get" and
   "Not in the trade" in trade mode. On a computer, squares drag between the three.
   Props:
     cards     [{ id, letter, pic, border, mut, traits, evo, level, side, aria }]
               pic: a sprite style object (null = none chosen yet); border: the rarity colour;
               mut: { src, alt } or null; traits: [{ src, alt }] strongest first;
               evo: the evolution icon ('' for none); side: 'give', 'get' or ''
     activeId  the selected square
     tradeOn   trade mode
     canAdd    false when there's no room for another
     sums      { give, get }  the "$1.2B/s" text over each side ('' when empty)
     onPick    function ( id )
     onAdd     function ( side )
     onMove    function ( id, side )  a square dropped on another side */
import { html, render } from 'ffb/ui';
import { useState, useRef } from 'preact/hooks';
import { Pic } from 'ffb/picker';

const SIDE = { give: 'var(--b-orange)', get: 'var(--b-blue)' };

function Square( { c, on, tradeOn, onPick, onDrag } ) {
	return html`<button type="button" role="tab" class="b-sq" aria-selected=${ on } aria-label=${ c.aria } style=${ { borderColor: c.border } }
		draggable=${ tradeOn ? 'true' : undefined } onDragStart=${ tradeOn ? ( e ) => onDrag( e, c.id ) : undefined }
		onClick=${ () => onPick( c.id ) }>
		<${ Pic } style=${ c.pic } />
		<span class="b-letter">${ c.letter }</span>
		${ c.mut && html`<img class="b-mut" src=${ c.mut.src } alt="" referrerpolicy="no-referrer" loading="lazy" />` }
		<span class="b-traits">${ c.traits.map( ( t ) => html`<img src=${ t.src } alt="" referrerpolicy="no-referrer" loading="lazy" />` ) }</span>
		<span class="b-lv">${ c.evo && html`<img src=${ c.evo } alt="" referrerpolicy="no-referrer" loading="lazy" />` }<span>Lv ${ c.level }</span></span>
		${ tradeOn && c.side && html`<span class="b-side" aria-hidden="true" style=${ { background: SIDE[ c.side ] } }></span>` }
	</button>`;
}

function AddButton( { label, onAdd } ) {
	return html`<button type="button" class="b-add" aria-label=${ label } onClick=${ onAdd }>+</button>`;
}

export function Squares( { cards, activeId, tradeOn, canAdd, sums, onPick, onAdd, onMove } ) {
	const drag = useRef( null );
	const [ over, setOver ] = useState( null );
	const onDrag = ( e, id ) => {
		drag.current = id;
		if ( e.dataTransfer ) {
			e.dataTransfer.effectAllowed = 'move';
			e.dataTransfer.setData( 'text/plain', String( id ) );
		}
	};
	const end = () => {
		drag.current = null;
		setOver( null );
	};
	const grid = ( list, side, label ) => html`<div class="b-grid" role="tablist" aria-label=${ label }>
		${ list.map( ( c ) => html`<${ Square } key=${ c.id } c=${ c } on=${ c.id === activeId } tradeOn=${ tradeOn } onPick=${ onPick } onDrag=${ onDrag } />` ) }
		${ canAdd && html`<${ AddButton } label=${ tradeOn ? 'Add a brainrot to ' + label : 'Add a brainrot' } onAdd=${ () => onAdd( side ) } />` }
	</div>`;

	if ( !tradeOn ) {
		return grid( cards, '', 'Your brainrots' );
	}
	const zone = ( key, label, color, total ) => html`<div class=${ 'b-zone' + ( over === key ? ' b-over-' + key : '' ) }
		onDragOver=${ ( e ) => {
			if ( drag.current === null ) {
				return;
			}
			e.preventDefault();
			if ( over !== key ) {
				setOver( key );
			}
		} }
		onDrop=${ ( e ) => {
			if ( drag.current === null ) {
				return;
			}
			e.preventDefault();
			const id = drag.current;
			end();
			onMove( id, key === 'out' ? '' : key );
		} }>
		<div class="b-zone-head"><b style=${ { color } }>${ label }</b><span>${ total || '' }</span></div>
		${ grid( cards.filter( ( c ) => ( c.side || 'out' ) === key ), key === 'out' ? '' : key, label ) }
	</div>`;
	return html`<div class="b-trade-rows" onDragEnd=${ end }>
		${ zone( 'give', 'I give', 'var(--b-orange)', sums.give ) }
		${ zone( 'get', 'I get', 'var(--b-blue)', sums.get ) }
		${ zone( 'out', 'Not in the trade', 'var(--b-soft)', '' ) }
	</div>`;
}

// for plain (non-module) pages like beta.js: draw it into a node, updating in place
export function mountSquares( node, props ) {
	render( html`<${ Squares } ...${ props } />`, node );
}
