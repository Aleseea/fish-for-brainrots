/* "All cards, best first": every chosen brainrot as a bar, compared now, at base
   (unevolved, level 1) or fully upgraded. Switching tabs happens in here, no redraw.
   Props:
     cards     [{ id, letter, name, mut, traits, now, base, max }]
               mut: { name, src } or { name, color }; traits: [{ name, src }] strongest first;
               now/base/max: $/s in each view
     activeId  the selected brainrot (its bar is blue)
     mode      'now', 'base' or 'max' to start on;  onMode( mode ) to remember it
     maxEvo, maxLevel  for the "Fully upgraded" note
     fmt       function ( number ) -> "$2.5B" style money text */
import { html, render } from 'ffb/ui';
import { useState } from 'preact/hooks';

const TABS = [ [ 'now', 'Now' ], [ 'base', 'Base' ], [ 'max', 'Max' ] ];

// 12.3 -> "12", 4.56 -> "4.6", 99.7 -> "over 99"
function pStr( x ) {
	return x >= 99.5 && x < 100 ? 'over 99' : x >= 10 ? String( Math.round( x ) ) : String( Math.round( x * 10 ) / 10 );
}

function MutMark( { m } ) {
	return m.src ?
		html`<img src=${ m.src } alt=${ m.name + ' mutation' } title=${ m.name } referrerpolicy="no-referrer" />` :
		html`<span class="b-sw" role="img" aria-label=${ m.name + ' mutation' } title=${ m.name } style=${ { background: m.color } }></span>`;
}

function Bar( { c, v, top, best, first, on, fmt } ) {
	const d = v / best - 1;
	return html`<div class="b-bar">
		<div class="b-bar-head">
			<span class="b-bar-label"><span>${ c.letter }</span><${ MutMark } m=${ c.mut } /><span class="b-bar-name">${ c.name }</span>
				${ c.traits.length > 0 && html`<span class="b-bar-div" aria-hidden="true"></span>` }
				${ c.traits.map( ( t ) => html`<img class="b-bar-tr" src=${ t.src } alt=${ t.name + ' trait' } title=${ t.name } referrerpolicy="no-referrer" />` ) }
			</span>
			<span style=${ { whiteSpace: 'nowrap', color: first ? 'var(--b-good)' : 'var(--b-soft)' } }>
				${ fmt( v ) }/s${ first ? ' · best' : d <= -0.99 ? ' · <1% of best' : ' −' + pStr( -d * 100 ) + '%' }
			</span>
		</div>
		<div class="b-bar-track"><div class=${ 'b-bar-fill' + ( on ? ' b-act' : '' ) } style=${ { width: Math.max( 2, v / top * 100 ) + '%' } }></div></div>
	</div>`;
}

export function Ranking( { cards, activeId, mode, onMode, maxEvo, maxLevel, fmt } ) {
	const [ m, setM ] = useState( mode || 'now' );
	const list = cards.slice().sort( ( a, b ) => b[ m ] - a[ m ] );
	const top = Math.max( 1, ...list.map( ( c ) => c[ m ] ) );
	const note = m === 'base' ? 'Unevolved at level 1' : m === 'max' ? 'Fully upgraded: Evo ' + maxEvo + ', level ' + maxLevel : 'At each card\'s current level and evolution';
	return html`<section class="b-section"><h2>All cards, best first</h2>
		<div class="b-tabs" role="tablist" aria-label="Compare at">
			${ TABS.map( ( t ) => html`<button type="button" role="tab" aria-selected=${ m === t[ 0 ] } onClick=${ () => {
				setM( t[ 0 ] );
				if ( onMode ) {
					onMode( t[ 0 ] );
				}
			} }>${ t[ 1 ] }</button>` ) }
		</div>
		<span class="b-rank-note">${ note }</span>
		${ !list.length && html`<p style=${ { margin: 0, color: 'var(--b-muted)', fontSize: '14px' } }>Choose a brainrot to start the ranking.</p>` }
		${ list.map( ( c, i ) => html`<${ Bar } key=${ c.id } c=${ c } v=${ c[ m ] } top=${ top } best=${ list[ 0 ][ m ] } first=${ i === 0 } on=${ c.id === activeId } fmt=${ fmt } />` ) }
	</section>`;
}

// for plain (non-module) pages like beta.js: draw it into a node, updating in place
export function mountRanking( node, props ) {
	render( html`<${ Ranking } ...${ props } />`, node );
}
