/* "Who earns the same": every mutation + trait version of a brainrot, grouped by
   the income it earns, as a bar chart (bars stacked by how many traits) with the
   versions at the chosen income listed under it. The classic Value page's view
   (calc.js renderSame), as a Preact component. calc.css styles it (.ffb-same-*).

   Props:
     catalog  { mutations: [{ name, mult, icon, color }], traits: [{ name, mult, icon }], maxTraits }
              (index 0 of mutations is Default). Pass the same object every time:
              the versions are worked out once per catalog.
     setup    { name, mut, traits: [trait indices], evo, level }
     rate     function ( multiplier ) -> $/s for this brainrot at its level and evolution
     fmt      function ( number ) -> "$2.5B" style money text
   Give it a key that changes with the setup, so a new brainrot starts unpicked. */
import { html, render } from 'ffb/ui';
import { useState } from 'preact/hooks';

// every version, keyed by its multiplier in hundredths (x1.25 -> 125)
const tieCache = new WeakMap();
export function incomeTies( catalog ) {
	let ties = tieCache.get( catalog );
	if ( ties ) {
		return ties;
	}
	const sets = [ [] ], max = catalog.maxTraits || 3, T = catalog.traits;
	( function grow( from, picked ) {
		for ( let i = from; i < T.length; i++ ) {
			const next = picked.concat( [ i ] );
			sets.push( next );
			if ( next.length < max ) {
				grow( i + 1, next );
			}
		}
	}( 0, [] ) );
	const by = {}, vals = [];
	let all = 0;
	catalog.mutations.forEach( ( m, mi ) => {
		sets.forEach( ( t ) => {
			let v = mi ? m.mult : 0;
			t.forEach( ( i ) => {
				v += T[ i ].mult;
			} );
			const k = Math.round( ( v || 1 ) * 100 );
			if ( !by[ k ] ) {
				by[ k ] = [];
				vals.push( k );
			}
			by[ k ].push( { m: mi, t } );
			all++;
		} );
	} );
	vals.sort( ( a, b ) => a - b );
	const most = Math.max( ...vals.map( ( k ) => by[ k ].length ) );
	ties = { by, vals, all, max: most };
	tieCache.set( catalog, ties );
	return ties;
}

export function totalKey( catalog, setup ) {
	let v = setup.mut ? catalog.mutations[ setup.mut ].mult : 0;
	setup.traits.forEach( ( i ) => {
		v += catalog.traits[ i ].mult;
	} );
	return Math.round( ( v || 1 ) * 100 );
}

const x2 = ( k ) => '×' + ( k / 100 ).toFixed( 2 );
const versions = ( n ) => n.toLocaleString( 'en-US' ) + ( n === 1 ? ' version' : ' versions' );
const r1 = ( v ) => Math.round( v * 100 ) / 100;

function Chart( { ties, mine, shown, picked, rate, fmt, onPick, onPoint } ) {
	const W = 760, H = 290, L = 40, R = 10, T = 10, B = 44;
	const lo = ties.vals[ 0 ], hi = ties.vals[ ties.vals.length - 1 ];
	const pw = W - L - R, ph = H - T - B, step = pw / ( ( hi - lo ) / 25 + 1 ), bw = Math.max( 2, step - 1.5 );
	const xOf = ( k ) => L + ( k - lo ) / 25 * step;
	const yOf = ( c ) => T + ph - c / ties.max * ph;
	return html`<svg viewBox="0 0 ${ W } ${ H }" role="img" aria-label="How many mutation and trait versions earn each multiplier">
		<g class="ffb-same-axis">
			${ [ 0, 100, 200, 300 ].filter( ( c ) => c <= ties.max ).map( ( c ) => html`
				<line x1=${ L } x2=${ W - R } y1=${ r1( yOf( c ) ) } y2=${ r1( yOf( c ) ) } />
				<text x=${ L - 6 } y=${ r1( yOf( c ) + 4 ) } text-anchor="end">${ c }</text>` ) }
			${ [ 1, 4, 7, 10, 13, 16, 19, 22 ].filter( ( v ) => v * 100 <= hi ).map( ( v ) => {
				const x = r1( xOf( v * 100 ) + bw / 2 );
				return html`
					<text x=${ x } y=${ T + ph + 16 } text-anchor="middle">×${ v }</text>
					<text x=${ x } y=${ T + ph + 31 } text-anchor="middle">${ fmt( rate( v ) ) }</text>`;
			} ) }
		</g>
		${ ties.vals.map( ( k ) => {
			const vs = ties.by[ k ], counts = [ 0, 0, 0, 0 ];
			vs.forEach( ( c ) => {
				counts[ Math.min( 3, c.t.length ) ]++;
			} );
			let y = T + ph;
			const pick = () => onPick( k );
			return html`<g class="ffb-same-bar" tabindex="0" role="button" aria-label=${ x2( k ) + ', ' + versions( vs.length ) }
				onClick=${ pick } onMouseEnter=${ () => onPoint( k ) }
				onKeyDown=${ ( e ) => {
					if ( e.key === 'Enter' || e.key === ' ' ) {
						e.preventDefault();
						pick();
					}
				} }>
				${ counts.map( ( c, t ) => {
					if ( !c ) {
						return null;
					}
					const hh = c / ties.max * ph;
					y -= hh;
					const cls = k === mine ? 'ffb-same-mine' : 'ffb-same-t' + t + ( k !== shown && picked !== null ? ' ffb-same-dim' : '' );
					return html`<rect x=${ r1( xOf( k ) ) } y=${ r1( y ) } width=${ r1( bw ) } height=${ r1( hh ) } class=${ cls } />`;
				} ) }
				${ k === shown && k !== mine && html`<rect x=${ r1( xOf( k ) - 1 ) } y=${ r1( yOf( vs.length ) - 1 ) } width=${ r1( bw + 2 ) } height=${ r1( vs.length / ties.max * ph + 2 ) } class="ffb-same-ring" />` }
				<rect x=${ r1( xOf( k ) ) } y=${ T } width=${ r1( Math.max( bw, step ) ) } height=${ ph } class="ffb-same-hit" />
			</g>`;
		} ) }
		<line x1=${ L } x2=${ W - R } y1=${ T + ph } y2=${ T + ph } class="ffb-same-base" />
	</svg>`;
}

function TraitSet( { c, catalog, yours } ) {
	const names = c.t.map( ( i ) => catalog.traits[ i ].name );
	const cls = 'ffb-same-set' + ( c.t.length ? '' : ' ffb-same-none' ) + ( yours ? ' ffb-same-yours' : '' );
	return html`<span class=${ cls } title=${ names.length ? names.join( ', ' ) : 'no traits' }>
		${ c.t.length ? c.t.map( ( i ) => {
			const t = catalog.traits[ i ];
			return t.icon ?
				html`<img class="ffb-icon" src=${ t.icon } alt=${ t.name } referrerpolicy="no-referrer" loading="lazy" />` :
				html`<span class="ffb-same-tname">${ t.name }</span>`;
		} ) : 'no traits' }
	</span>`;
}

export function SameIncome( { catalog, setup, rate, fmt } ) {
	const ties = incomeTies( catalog );
	const mine = totalKey( catalog, setup );
	const [ picked, setPicked ] = useState( null );
	const [ all, setAll ] = useState( false );
	const [ pointed, setPointed ] = useState( null );
	const shown = picked !== null && ties.by[ picked ] ? picked : mine;
	const list = ties.by[ shown ];
	const rateText = ( k ) => fmt( rate( k / 100 ) ) + '/s';
	const mineKey = setup.traits.slice().sort( ( a, b ) => a - b ).join();
	const n = ties.by[ mine ].length;
	const tipK = pointed !== null ? pointed : shown;
	const pick = ( k ) => {
		setPicked( k === mine ? null : k );
		setAll( false );
	};

	const groups = {}, order = [];
	list.forEach( ( c ) => {
		if ( !groups[ c.m ] ) {
			groups[ c.m ] = [];
			order.push( c.m );
		}
		groups[ c.m ].push( c );
	} );
	order.sort( ( a, b ) => catalog.mutations[ b ].mult - catalog.mutations[ a ].mult || b - a );
	const mutName = catalog.mutations[ setup.mut ].name;
	const traitNames = setup.traits.map( ( i ) => catalog.traits[ i ].name );

	return html`<div class="ffb-same">
		<p class="ffb-same-sum">
			${ mutName + ( traitNames.length ? ' + ' + traitNames.join( ', ' ) : '' ) + ' ' + setup.name + ', ' + ( setup.evo ? 'Evo ' + setup.evo + ', ' : '' ) + 'level ' + setup.level + ': ' }
			<b>${ x2( mine ) } · ${ rateText( mine ) }</b>
			${ n > 1 ? '. ' + ( n - 1 ).toLocaleString( 'en-US' ) + ' other ' + ( n === 2 ? 'version earns' : 'versions earn' ) + ' exactly the same.' : '. No other version earns exactly this.' }
		</p>
		<p class="ffb-same-note">Every brainrot has the same ${ ties.all.toLocaleString( 'en-US' ) } mutation and trait versions. Each bar is one income; its height is how many versions earn it. The gold bar is the brainrot above, and the $/s under the bars are for it at its level and evolution.</p>
		<div class="ffb-same-legend" aria-hidden="true">
			${ [ [ 't0', 'no traits' ], [ 't1', '1 trait' ], [ 't2', '2 traits' ], [ 't3', '3 traits' ], [ 'mine', 'this one' ] ].map( ( x ) => html`<span><i class=${ 'ffb-same-key ffb-same-key-' + x[ 0 ] }></i>${ x[ 1 ] }</span>` ) }
		</div>
		<div class="ffb-same-chart" onMouseLeave=${ () => setPointed( null ) }>
			<${ Chart } ties=${ ties } mine=${ mine } shown=${ shown } picked=${ picked } rate=${ rate } fmt=${ fmt } onPick=${ pick } onPoint=${ setPointed } />
		</div>
		<p class="ffb-same-tip" aria-live="polite">
			<strong>${ x2( tipK ) } · ${ rateText( tipK ) }</strong> · ${ versions( ties.by[ tipK ].length ) }${ tipK === mine ? ' (this one)' : '' }. Tap a bar to list them.
		</p>
		<h3 class="ffb-same-h">${ picked !== null && shown !== mine ?
			'Every version at ' + x2( shown ) + ' (' + rateText( shown ) + '): ' + list.length.toLocaleString( 'en-US' ) :
			'Earns the same as this one: ' + versions( list.length ) }</h3>
		<div class="ffb-same-ties">
			${ ( all ? order : order.slice( 0, 5 ) ).map( ( mi ) => {
				const m = catalog.mutations[ mi ];
				return html`<div class="ffb-same-row" key=${ mi }>
					<div class="ffb-same-mut">
						${ mi ? ( m.icon ? html`<img class="ffb-icon ffb-same-micon" src=${ m.icon } alt="" referrerpolicy="no-referrer" />` : html`<span class="ffb-same-swatch" style=${ { background: m.color } }></span>` ) : null }
						<span>${ m.name }</span>
					</div>
					<div class="ffb-same-sets">
						${ groups[ mi ].map( ( c ) => html`<${ TraitSet } c=${ c } catalog=${ catalog } yours=${ c.m === setup.mut && c.t.join() === mineKey } />` ) }
					</div>
				</div>`;
			} ) }
			${ order.length > 5 && html`<button type="button" class="ffb-same-link" onClick=${ () => setAll( !all ) }>${ all ? 'Show fewer' : 'Show all ' + order.length + ' mutations' }</button>` }
		</div>
		${ picked !== null && shown !== mine && html`<div class="ffb-same-links"><button type="button" class="ffb-same-link" onClick=${ () => pick( mine ) }>Back to this brainrot</button></div>` }
	</div>`;
}

// for plain (non-module) pages like beta.js: draw it into a node, updating in place
export function mountSameIncome( node, props ) {
	render( html`<${ SameIncome } ...${ props } />`, node );
}
