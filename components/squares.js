/* Brainrot squares. Square is one; Squares is the Value beta's row (or "I give", "I get"
   and "Not in the trade" in trade mode). My Brainrots (mine.js) uses Square too.

   Square props:
     c         { id, letter?, pic, border, mut, traits, evo, level, side?, aria }
               pic: a sprite style object (null = none chosen yet); border: the rarity colour;
               mut: { src, color } or null (a coloured square when there's no icon, or it won't load); traits: [{ src }] strongest first; evo: the evolution icon ('' for none)
     on        selected;  role: 'tab' (aria-selected, the default) or 'button' (aria-pressed)
     onPick
     sideBar   show the trade side's coloured bar
     tag       { text, bg }  a band across the top ("Move in", "Swap out"...), or null
     cap, capColor  a line under the square (its $/s, say); with it, the square comes in a cell
     drag      from useDragMove() (components/drag.js) to let it be dragged; dragging: this one is
     dropProps handlers for dropping another square onto this one (drag.target(...))

   Squares props:
     cards     [Square's c, with side: 'give', 'get' or '']
     activeId, tradeOn, canAdd
     sums      { give, get }  the "$1.2B/s" text over each side ('' when empty)
     onPick( id ), onAdd( side ), onMove( id, side )  a square dropped on another side */
import { html, render } from 'ffb/ui';
import { Pic } from 'ffb/picker';
import { useDragMove } from 'ffb/drag';
import { useState } from 'preact/hooks';

// the mutation's icon in the corner, or a square of its colour when it has none yet (or it won't load)
function MutBadge( { m, low } ) {
	const [ broken, setBroken ] = useState( '' );
	const cls = 'b-mut' + ( low ? ' b-mut-low' : '' );
	if ( !m.src || broken === m.src ) {
		return html`<span class=${ cls + ' b-mut-sq' } aria-hidden="true" style=${ { background: m.color || '#8a8a90' } }></span>`;
	}
	return html`<img class=${ cls } draggable="false" src=${ m.src } alt="" referrerpolicy="no-referrer" loading="lazy" onError=${ () => setBroken( m.src ) } />`;
}

const SIDE = { give: 'var(--b-orange)', get: 'var(--b-blue)' };

export function Square( { c, on, role, onPick, sideBar, tag, cap, capColor, drag, dragging, dropProps } ) {
	const canDrag = !!drag && !!c.pic;
	const sel = role === 'button' ? { 'aria-pressed': !!on } : { role: 'tab', 'aria-selected': !!on };
	const sq = html`<button type="button" class=${ 'b-sq' + ( dragging ? ' b-sq-dragging' : '' ) + ( canDrag ? ' b-sq-grab' : '' ) } ...${ sel }
		aria-label=${ c.aria + ( tag ? ', ' + tag.text : '' ) } style=${ { borderColor: c.border } }
		draggable=${ canDrag ? 'true' : undefined } onDragStart=${ canDrag ? ( e ) => drag.start( e, c.id ) : undefined } onDragEnd=${ canDrag ? drag.end : undefined }
		onClick=${ () => onPick( c.id ) } ...${ dropProps || {} }>
		<${ Pic } style=${ c.pic } />
		${ c.letter && html`<span class="b-letter">${ c.letter }</span>` }
		${ tag && html`<span class="b-sq-tag" style=${ { background: tag.bg } }>${ tag.text }</span>` }
		${ c.mut && html`<${ MutBadge } m=${ c.mut } low=${ !!tag } />` }
		<span class="b-traits">${ c.traits.map( ( t ) => html`<img draggable="false" src=${ t.src } alt="" referrerpolicy="no-referrer" loading="lazy" />` ) }</span>
		<span class="b-lv">${ c.evo && html`<img draggable="false" src=${ c.evo } alt="" referrerpolicy="no-referrer" loading="lazy" />` }<span>Lv ${ c.level }</span></span>
		${ sideBar && c.side && html`<span class="b-side" aria-hidden="true" style=${ { background: SIDE[ c.side ] } }></span>` }
	</button>`;
	if ( cap === undefined ) {
		return sq;
	}
	return html`<div class="b-sq-cell" role="listitem">${ sq }<span class="b-sq-cap" style=${ { color: capColor } }>${ cap }</span></div>`;
}

function AddButton( { label, onAdd } ) {
	return html`<button type="button" class="b-add" aria-label=${ label } onClick=${ onAdd }>+</button>`;
}

export function Squares( { cards, activeId, tradeOn, canAdd, sums, onPick, onAdd, onMove } ) {
	const d = useDragMove();
	const grid = ( list, side, label ) => html`<div class="b-grid" role="tablist" aria-label=${ label }>
		${ list.map( ( c ) => html`<${ Square } key=${ c.id } c=${ c } on=${ c.id === activeId } onPick=${ onPick } sideBar=${ tradeOn }
			drag=${ tradeOn ? d : null } dragging=${ d.drag === c.id } />` ) }
		${ canAdd && html`<${ AddButton } label=${ tradeOn ? 'Add a brainrot to ' + label : 'Add a brainrot' } onAdd=${ () => onAdd( side ) } />` }
	</div>`;

	if ( !tradeOn ) {
		return grid( cards, '', 'Your brainrots' );
	}
	const zone = ( key, label, color, total ) => html`<div class=${ 'b-zone' + ( d.over === key ? ' b-over-' + key : '' ) }
		...${ d.zone( key, true, ( id ) => onMove( id, key === 'out' ? '' : key ) ) }>
		<div class="b-zone-head"><b style=${ { color } }>${ label }</b><span>${ total || '' }</span></div>
		${ grid( cards.filter( ( c ) => ( c.side || 'out' ) === key ), key === 'out' ? '' : key, label ) }
	</div>`;
	return html`<div class="b-trade-rows">
		${ zone( 'give', 'I give', 'var(--b-orange)', sums.give ) }
		${ zone( 'get', 'I get', 'var(--b-blue)', sums.get ) }
		${ zone( 'out', 'Not in the trade', 'var(--b-soft)', '' ) }
	</div>`;
}

// for plain (non-module) pages like beta.js: draw it into a node, updating in place
export function mountSquares( node, props ) {
	render( html`<${ Squares } ...${ props } />`, node );
}
