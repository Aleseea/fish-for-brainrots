/* My Brainrots (beta): your brainrots as squares, in your base and in storage, with
   what your base earns and a form to add or change one. Designed on the "Brainrot
   Value beta" canvas (My Brainrots page, Dec 2026). Reads and writes the same saved
   list and profile as the classic page (calc.js), so the two always agree.
   Props: D (the wiki's catalog), onStats() opens My stats, onClassic() switches back. */
import { html, render } from 'ffb/ui';
import { useState, useEffect, useRef } from 'preact/hooks';
import { Pic } from 'ffb/picker';
import { Square } from 'ffb/squares';
import { BrainrotEditor } from 'ffb/editor';
import { Fold } from 'ffb/fold';
import { parseCash, MoneyInput } from 'ffb/plan';
import { useDragMove } from 'ffb/drag';
import { game, fmt, UNITS, spriteStyle, readProfile, saveProfileHours, readCollection, writeCollection, wheelFor, wheelCash } from 'ffb/game';

const COLS_WIDE = 8, COLS_PHONE = 4;
const PLAY = [ [ 0.5, '30 min' ], [ 1, '1 hour' ], [ 3, '3 hours' ], [ 8, '8 hours' ], [ 24, '1 day' ] ];
const SORTS = [ [ 'now', 'Income' ], [ 'max', 'Maxed' ], [ 'lv1', 'Base $/s' ], [ 'level', 'Level' ], [ 'rarity', 'Rarity' ], [ 'name', 'Name' ], [ 'next', 'Next goal' ] ];
let nextId = 1;
const withIds = ( rows ) => rows.map( ( r ) => Object.assign( { id: nextId++ }, r ) );
const copyRow = ( r ) => Object.assign( {}, r, { traits: r.traits.slice() } );

function useWide() {
	const q = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia( '(min-width: 900px)' ) : null;
	const [ wide, setWide ] = useState( q ? q.matches : false );
	useEffect( () => {
		if ( !q ) {
			return;
		}
		const on = () => setWide( q.matches );
		q.addEventListener ? q.addEventListener( 'change', on ) : q.addListener( on );
		return () => ( q.removeEventListener ? q.removeEventListener( 'change', on ) : q.removeListener( on ) );
	}, [] );
	return wide;
}

function playLabel( h ) {
	return h < 1 ? '30 min of play' : h === 1 ? '1 hour of play' : h >= 24 ? '1 day of play' : h + ' hours of play';
}
function span( s ) {
	return s < 1 ? 'under a second' : s < 60 ? Math.round( s ) + ' seconds' : s < 3600 ? Math.round( s / 60 ) + ' min' :
		s < 86400 ? Math.floor( s / 3600 ) + ' h ' + Math.round( ( s % 3600 ) / 60 ) + ' min' : s < 86400 * 365 ? Math.round( s / 86400 * 10 ) / 10 + ' days' : 'over a year';
}

/* ---- what one square shows (components/squares.js draws it) ---- */
function squareView( g, r ) {
	return {
		id: r.id, level: r.level, pic: r.name ? spriteStyle( r.name ) : null,
		border: r.name ? g.rarityColor( r.name ) : 'var(--b-line)',
		mut: g.mutBadge( r.mutation ),
		traits: g.byBest( r.traits ).map( ( n ) => ( { src: g.traitIcon( n ) } ) ).filter( ( x ) => x.src ),
		evo: r.evo ? g.stages[ r.evo ].icon : '',
		aria: ( r.mutation !== g.defaultMut ? r.mutation + ' ' : '' ) + ( r.name || 'New brainrot' ) + ', ' + ( r.traits.join( ', ' ) || 'no traits' ) + ', ' +
			( r.evo ? 'Evo ' + r.evo : 'not evolved' ) + ', level ' + r.level
	};
}

/* ---- the form ---- */
function Editor( { r, g, D, full, edRef, onChange, onDone, onCancel, onAnother, onDup, onRemove } ) {
	const b = r.name && g.BR[ r.name ];
	return html`<div class="m-form" ref=${ edRef } role="group" aria-label=${ r.name || 'New brainrot' }
		onKeyDown=${ ( e ) => {
			// Esc in a picker closes its list; anywhere else in the form it closes the form
			if ( e.key === 'Escape' && !( e.target.getAttribute && e.target.getAttribute( 'role' ) === 'combobox' ) ) {
				onCancel();
			}
		} }>
		<div class="m-form-head">
			${ b && html`<${ Pic } style=${ spriteStyle( r.name ) } px=${ 48 } />` }
			<div class="m-form-title"><b>${ r.name || 'New brainrot' }</b>
				<small style=${ { color: b ? D.rarityColors[ b[ 1 ] ] || 'var(--b-soft)' : 'var(--b-muted)' } }>${ b ? b[ 1 ] : 'Choose which brainrot it is' }</small></div>
			${ r.name && html`<button type="button" class="m-icon-btn" aria-label="Duplicate this brainrot" title="Duplicate" onClick=${ onDup }>
				<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg></button>` }
			<button type="button" class="m-icon-btn" aria-label="Remove this brainrot" title="Remove" onClick=${ onRemove }>
				<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
			<button type="button" class="m-icon-btn m-x" aria-label="Close without saving" title="Close without saving" onClick=${ onCancel }>
				<svg width="18" height="18" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg></button>
		</div>
		<${ BrainrotEditor } card=${ r } mutKey=${ r.mutation } brainrots=${ g.brainrotItems } mutations=${ g.mutationItems } stages=${ g.stages }
			traits=${ g.traitsBest } maxTraits=${ D.maxTraits || 3 } maxLevel=${ D.maxLevel } idp="m"
			onChange=${ ( p ) => onChange( p.mut !== undefined ? { mutation: p.mut } : p ) } />
		<div class="m-switch-row">
			<div><b>${ r.inBase ? 'In my base' : 'In storage' }</b>${ !r.inBase && full && html`<small class="m-warn">Your base is full: one will need to come out.</small>` }</div>
			<button type="button" role="switch" class="m-switch" aria-checked=${ !!r.inBase } aria-label="In my base" onClick=${ () => onChange( { inBase: !r.inBase } ) }><span></span></button>
		</div>
		<div class="m-figs">
			<div><span>Income</span><b class="m-money">${ g.known( r ) ? fmt( g.inc( r ) ) + '/s' : '—' }</b></div>
			<div><span>Fully upgraded</span><b>${ g.known( r ) ? fmt( g.maxed( r ) ) + '/s' : '—' }</b></div>
			<div><span>Sells for</span><b>${ g.known( r ) ? fmt( g.sell( r ) ) : '—' }</b></div>
		</div>
		<div class="m-actions">
			<button type="button" class="m-done" onClick=${ onDone }>Done</button>
			<button type="button" class="m-another" onClick=${ onAnother }>Add another</button>
		</div>
		${ r.name && html`<p class="m-links"><a href=${ '?brainrot=' + encodeURIComponent( r.name ) + '#value' }>Open in Value</a></p>` }
	</div>`;
}

/* ---- the page ---- */
export function MyBrainrots( { D, onStats, onClassic } ) {
	const g = game( D );
	const wide = useWide();
	const load = () => {
		const c = readCollection( D );
		return { rows: withIds( c.rows ), blocked: c.blocked };
	};
	const [ data, setData ] = useState( load );
	const [ profile, setProfile ] = useState( readProfile );
	const [ sel, setSel ] = useState( 0 );
	const [ snap, setSnap ] = useState( null );
	const [ sort, setSort ] = useState( 'now' );
	const [ q, setQ ] = useState( '' );
	const [ nudgeOff, setNudgeOff ] = useState( false );
	const [ earnText, setEarnText ] = useState( '' );
	const [ unit, setUnit ] = useState( 11 );
	const dr = useDragMove();
	const [ dropNote, setDropNote ] = useState( '' );
	const [ scrollTick, setScrollTick ] = useState( 0 );
	const edEl = useRef( null );
	const rows = data.rows;

	// the classic page or My stats may have changed things: pick them up when shown again
	useEffect( () => {
		const fresh = () => {
			setProfile( readProfile() );
			if ( !sel ) {
				setData( load() );
			}
		};
		window.addEventListener( 'ffb-mine-show', fresh );
		window.addEventListener( 'ffb-profile-changed', fresh );
		return () => {
			window.removeEventListener( 'ffb-mine-show', fresh );
			window.removeEventListener( 'ffb-profile-changed', fresh );
		};
	}, [ sel ] );
	// opening the form brings its top into view, once the layout has settled
	useEffect( () => {
		if ( !scrollTick ) {
			return;
		}
		const t = setTimeout( () => {
			const el = edEl.current;
			if ( !el ) {
				return;
			}
			const still = window.matchMedia && window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
			const top = window.scrollY + el.getBoundingClientRect().top - 12;
			if ( Math.abs( top - window.scrollY ) > 4 ) {
				window.scrollTo( { top: Math.max( 0, top ), behavior: still ? 'auto' : 'smooth' } );
			}
		}, 80 );
		return () => clearTimeout( t );
	}, [ scrollTick ] );

	const save = ( next ) => {
		setData( { rows: next, blocked: data.blocked } );
		if ( !data.blocked ) {
			writeCollection( next );
		}
	};
	const SLOTS = profile.slots;
	const named = rows.filter( ( r ) => r.name );
	const inBase = named.filter( ( r ) => r.inBase ), stored = named.filter( ( r ) => !r.inBase );
	const usedSlots = rows.filter( ( r ) => r.inBase ).length;
	const ranked = inBase.slice().sort( ( a, b ) => g.inc( b ) - g.inc( a ) );
	const extra = ranked.slice( SLOTS );
	const overBy = Math.max( 0, inBase.length - SLOTS );
	const raw = ranked.slice( 0, SLOTS ).reduce( ( t, r ) => t + g.inc( r ), 0 );
	const now = raw * profile.mult;
	const maxAll = ranked.slice( 0, SLOTS ).reduce( ( t, r ) => t + g.maxed( r ), 0 ) * profile.mult;
	// the wheel pays minutes of your income, but counts evolutions 8 to 10 as evolution 7
	const wheelPerSec = ranked.slice( 0, SLOTS ).reduce( ( t, r ) => t + g.inc( r.evo > 7 ? Object.assign( {}, r, { evo: 7 } ) : r ), 0 ) * profile.mult;
	const wheel = wheelFor( profile.rebirth );
	const spins = wheelCash( wheel, wheelPerSec );

	// the one swap that helps most
	let tip = null;
	if ( !overBy && stored.length ) {
		const best = stored.slice().sort( ( a, b ) => g.inc( b ) - g.inc( a ) )[ 0 ];
		if ( inBase.length >= SLOTS ) {
			const worst = ranked[ ranked.length - 1 ];
			if ( g.inc( best ) > g.inc( worst ) ) {
				tip = { inn: best, out: worst, gain: ( g.inc( best ) - g.inc( worst ) ) * profile.mult };
			}
		} else if ( g.known( best ) ) {
			tip = { inn: best, out: null, gain: g.inc( best ) * profile.mult };
		}
	}

	// opening, closing and changing the form
	const open = ( r, isNew ) => {
		setSel( r.id );
		setSnap( isNew ? { id: r.id, isNew: true } : copyRow( r ) );
		setScrollTick( ( n ) => n + 1 );
	};
	const close = () => {
		setSel( 0 );
		setSnap( null );
	};
	const cancel = () => {
		if ( snap ) {
			save( snap.isNew ? rows.filter( ( r ) => r.id !== snap.id ) : rows.map( ( r ) => ( r.id === snap.id ? snap : r ) ) );
		}
		close();
	};
	const change = ( id, patch ) => save( rows.map( ( r ) => ( r.id === id ? Object.assign( {}, r, patch ) : r ) ) );
	// a new one goes in the base while there's room, unless it was added to storage
	const add = ( want ) => {
		const r = { id: nextId++, name: '', mutation: g.defaultMut, traits: [], evo: 0, level: 1, inBase: !!want && usedSlots < SLOTS };
		save( rows.concat( [ r ] ) );
		open( r, true );
	};
	const dup = ( src ) => {
		const r = Object.assign( copyRow( src ), { id: nextId++, inBase: !!src.inBase && usedSlots < SLOTS } );
		const at = rows.indexOf( src );
		save( rows.slice( 0, at + 1 ).concat( [ r ], rows.slice( at + 1 ) ) );
		open( r, true );
	};
	const moveTo = ( id, toBase, onto ) => {
		setDropNote( '' );
		const d = rows.find( ( r ) => r.id === id );
		if ( !d || !!d.inBase === toBase ) {
			return;
		}
		if ( toBase && usedSlots >= SLOTS ) {
			if ( !onto || !onto.inBase ) {
				setDropNote( 'Your base is full: drop it on the one it should replace.' );
				return;
			}
			save( rows.map( ( r ) => ( r.id === id ? Object.assign( {}, r, { inBase: true } ) : r.id === onto.id ? Object.assign( {}, r, { inBase: false } ) : r ) ) );
			return;
		}
		save( rows.map( ( r ) => ( r.id === id ? Object.assign( {}, r, { inBase: toBase } ) : r ) ) );
	};

	const cur = rows.find( ( r ) => r.id === sel ) || null;
	// the cost of its next goal: level 200, or at 200 the next evolution back up to 200
	// (evolving is free and drops it to level 1); Infinity when fully upgraded
	const nextCost = ( r ) => {
		const ML = D.maxLevel, s = g.base( r ) * g.total( r );
		return r.level < ML ? g.climb( s, r.evo, r.level, ML ) : r.evo < D.maxEvolution ? g.climb( s, r.evo + 1, 1, ML ) : Infinity;
	};
	const sorters = {
		now: ( a, b ) => g.inc( b ) - g.inc( a ), max: ( a, b ) => g.maxed( b ) - g.maxed( a ), lv1: ( a, b ) => g.lv1( b ) - g.lv1( a ),
		level: ( a, b ) => ( b.evo - a.evo ) || ( b.level - a.level ),
		rarity: ( a, b ) => g.rarityOrder.indexOf( g.rarity( b.name ) ) - g.rarityOrder.indexOf( g.rarity( a.name ) ) || g.base( b ) - g.base( a ),
		name: ( a, b ) => ( a.name < b.name ? -1 : 1 ),
		next: ( a, b ) => ( !g.known( a ) - !g.known( b ) ) || ( nextCost( a ) === nextCost( b ) ? 0 : nextCost( a ) < nextCost( b ) ? -1 : 1 )
	};
	const cap = ( r ) => sort === 'max' ? [ fmt( g.maxed( r ) ) + '/s', 'var(--b-soft)' ] : sort === 'lv1' ? [ fmt( g.lv1( r ) ) + '/s', 'var(--b-soft)' ] :
		sort === 'level' ? [ ( r.evo ? 'Evo ' + r.evo + ' · ' : '' ) + 'Lv ' + r.level, 'var(--b-soft)' ] :
		sort === 'rarity' ? [ g.rarity( r.name ), g.rarityColor( r.name ) ] :
		sort === 'next' ? ( nextCost( r ) === Infinity ? [ 'Maxed', 'var(--b-soft)' ] : [ fmt( nextCost( r ) ), 'var(--b-soft)' ] ) : [ fmt( g.inc( r ) ) + '/s', 'var(--b-money)' ];
	const needle = q.trim().toLowerCase();
	const match = ( r ) => !needle || ( r.name || '' ).toLowerCase().indexOf( needle ) >= 0 || ( r.mutation || '' ).toLowerCase().indexOf( needle ) >= 0;
	const order = ( list ) => list.filter( match ).sort( ( a, b ) => ( !a.name ) - ( !b.name ) || ( a.name && b.name ? sorters[ sort ]( a, b ) : 0 ) );
	const tagOf = ( r ) => extra.indexOf( r ) >= 0 ? { text: 'No slot', bg: '#b8561c' } : tip && tip.inn === r ? { text: 'Move in', bg: '#2f8a3e' } :
		tip && tip.out === r ? { text: 'Swap out', bg: '#b8561c' } : null;

	const editor = cur && html`<${ Editor } key=${ cur.id } r=${ cur } g=${ g } D=${ D } full=${ usedSlots >= SLOTS } edRef=${ edEl }
		onChange=${ ( p ) => change( cur.id, p ) } onDone=${ close } onCancel=${ cancel } onAnother=${ () => add( cur.inBase ) }
		onDup=${ () => dup( cur ) } onRemove=${ () => {
			save( rows.filter( ( r ) => r.id !== cur.id ) );
			close();
		} } />`;

	const grid = ( list, toBase ) => {
		const cols = wide ? COLS_WIDE : COLS_PHONE;
		const cells = list.map( ( r ) => {
			const c = cap( r ), known = g.known( r );
			return html`<${ Square } key=${ r.id } c=${ squareView( g, r ) } role="button" on=${ r.id === sel } tag=${ tagOf( r ) }
				cap=${ r.name ? ( known ? c[ 0 ] : 'not on the wiki' ) : 'Choose one' } capColor=${ known ? c[ 1 ] : 'var(--b-muted)' }
				onPick=${ () => ( r.id === sel ? close() : open( r, false ) ) }
				drag=${ wide ? dr : null } dragging=${ dr.drag === r.id }
				dropProps=${ dr.target( dr.drag !== null && dr.drag !== r.id, ( id ) => moveTo( id, !!r.inBase, r ) ) } />`;
		} );
		// phone: the form opens under the tapped square's row
		if ( !wide && cur ) {
			const i = list.indexOf( cur );
			if ( i >= 0 ) {
				cells.splice( Math.min( cells.length, Math.floor( i / cols ) * cols + cols ), 0, html`<div class="m-inline" key="form" role="listitem">${ editor }</div>` );
			}
		}
		return cells;
	};
	const zone = ( key, toBase ) => {
		const d = dr.drag !== null ? rows.find( ( r ) => r.id === dr.drag ) : null;
		const live = !!d && !!d.inBase !== toBase;
		return Object.assign( dr.zone( key, live, ( id ) => moveTo( id, toBase, null ) ), {
			cls: 'm-zone' + ( live ? ' m-zone-live' : '' ) + ( live && dr.over === key ? ' m-zone-over' : '' ),
			hint: toBase && dropNote ? dropNote : live && wide ? ( toBase ? ( usedSlots >= SLOTS ? 'Full: drop it on the one it should replace' : 'Drop here to put it in your base' ) : 'Drop here to put it in storage' ) : ''
		} );
	};
	const baseList = order( rows.filter( ( r ) => r.inBase ) ), storeList = order( rows.filter( ( r ) => !r.inBase ) );
	const zb = zone( 'base', true ), zs = zone( 'store', false );
	const earn = ( () => {
		if ( !earnText.trim() ) {
			return [ 'Type an amount and pick its unit, like 2.5 and Dc.', 'var(--b-muted)' ];
		}
		const amt = parseCash( earnText, UNITS, unit );
		if ( amt === null ) {
			return [ 'That amount isn\'t clear. Type a number and pick its unit.', 'var(--b-orange)' ];
		}
		if ( !now ) {
			return [ 'Put a brainrot in your base first.', 'var(--b-muted)' ];
		}
		return [ 'Your base earns ' + fmt( amt ) + ' in ' + span( amt / now ) + ' of play.', 'var(--b-text)' ];
	} )();
	const hours = PLAY.some( ( p ) => p[ 0 ] === profile.hours ) ? profile.hours : 1;

	const summary = html`<section class="m-sum" aria-label="Your base">
		<div class="m-sum-top"><span class="b-label">Your base earns</span><b class="m-big">${ fmt( now ) }/s</b>
			${ profile.mult !== 1 && html`<span class="m-mult" title="Your base multiplier, from My stats">×${ profile.mult }</span>` }</div>
		<div class="m-stats">
			<div><span>Slots</span><b style=${ { color: overBy ? 'var(--b-orange)' : null } }>${ inBase.length } / ${ SLOTS }</b></div>
			<div><span>${ playLabel( hours ) }</span><b class="m-money">${ fmt( now * 3600 * hours ) }</b></div>
			<div><span>Fully upgraded</span><b>${ fmt( maxAll ) }/s</b></div>
		</div>
		<div class="m-chips" role="group" aria-label="Hours of play">
			${ PLAY.map( ( p ) => html`<button type="button" class="m-chip" aria-pressed=${ hours === p[ 0 ] } onClick=${ () => {
				saveProfileHours( p[ 0 ] );
				setProfile( readProfile() );
			} }>${ p[ 1 ] }</button>` ) }
		</div>
		<div class="m-wheel" aria-label="Wheel cash">
			<div class="m-wheel-head"><span class="b-label">Wheel cash</span><span>${ wheel.name } Wheel${ profile.saved ? ' · rebirth ' + profile.rebirth : '' }</span></div>
			<div class="m-stats m-stats-2">
				${ spins.map( ( s, i ) => html`<div><span>${ i ? 'Large' : 'Small' } · ${ s.min } min</span><b class="m-money">${ fmt( s.amount ) }</b></div>` ) }
			</div>
			<small>${ !profile.saved ? 'Add your rebirth in My stats to use your wheel. ' : '' }A ×2 or ×5 cash boost multiplies these.${ wheelPerSec < now ? ' The wheel counts Evo 8 to 10 as Evo 7.' : '' }</small>
		</div>
		<div class="b-folds m-earn-fold">
			<${ Fold } title="How long to earn" open=${ false }>
				<div class="m-earn">
					<${ MoneyInput } id="m-earn" label="Amount to earn" text=${ earnText } onText=${ setEarnText } units=${ UNITS } unit=${ unit } onUnit=${ setUnit } />
					<span style=${ { color: earn[ 1 ] } }>${ earn[ 0 ] }</span>
				</div>
			<//>
		</div>
	</section>`;

	// suggestions about the squares sit just above them, not in the base card
	const tips = html`<div class="m-tips">
		${ !inBase.length && named.length > 0 && html`<div class="m-tip">
			<span>Nothing is marked as in your base yet.</span>
			<button type="button" onClick=${ () => {
				const best = named.slice().sort( ( a, b ) => g.inc( b ) - g.inc( a ) ).slice( 0, SLOTS );
				save( rows.map( ( r ) => ( best.indexOf( r ) >= 0 ? Object.assign( {}, r, { inBase: true } ) : r ) ) );
			} }>Put my best ${ Math.min( SLOTS, named.length ) } in</button>
		</div>` }
		${ tip && html`<div class="m-tip">
			<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M9 15V4M4.5 8.5L9 4l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
			<span>${ tip.out ? 'Swap ' + tip.out.name + ' out for ' + tip.inn.name + ': +' + fmt( tip.gain ) + '/s' : 'You have a free slot: move ' + tip.inn.name + ' in for +' + fmt( tip.gain ) + '/s' }</span>
			<button type="button" onClick=${ () => save( rows.map( ( r ) => ( r === tip.inn ? Object.assign( {}, r, { inBase: true } ) : r === tip.out ? Object.assign( {}, r, { inBase: false } ) : r ) ) ) }>${ tip.out ? 'Swap them' : 'Move it in' }</button>
		</div>` }
	</div>`;

	const section = ( title, cls, note, noteColor, list, toBase, z, empty ) => html`<section class=${ z.cls } aria-label=${ title }
		onDragOver=${ z.onDragOver } onDragLeave=${ z.onDragLeave } onDrop=${ z.onDrop }>
		<div class="m-sec-head"><h3 class=${ cls }>${ title }</h3><span style=${ { color: noteColor } }>${ note }</span></div>
		${ toBase && overBy > 0 && html`<div class="m-over" role="alert">
			<span>That's ${ overBy } more than your ${ SLOTS } slots, so ${ overBy === 1 ? extra[ 0 ].name + ' (your weakest) isn\'t counted' : 'your ' + overBy + ' weakest aren\'t counted' }. Take ${ overBy === 1 ? 'one' : overBy } out, or add your rebirth slots in <a href="#collection" onClick=${ ( e ) => {
				e.preventDefault();
				onStats();
			} }>My stats</a>.</span>
			<button type="button" onClick=${ () => save( rows.map( ( r ) => ( extra.indexOf( r ) >= 0 ? Object.assign( {}, r, { inBase: false } ) : r ) ) ) }>
				${ overBy === 1 ? 'Move ' + extra[ 0 ].name + ' to storage' : 'Move the ' + overBy + ' weakest to storage' }</button>
		</div>` }
		${ z.hint && html`<p class="m-hint" style=${ { color: dropNote && toBase ? 'var(--b-orange)' : null } }>${ z.hint }</p>` }
		${ !list.length && html`<p class="m-empty">${ empty }</p>` }
		<div class=${ 'm-grid' + ( wide ? ' m-grid-wide' : '' ) } role="list">
			${ grid( list, toBase ) }
			${ !needle && ( toBase ? usedSlots < SLOTS : true ) && html`<div class="b-sq-cell" role="listitem">
				<button type="button" class="b-add" aria-label=${ toBase ? 'Add a brainrot to your base' : 'Add a brainrot to storage' } onClick=${ () => add( toBase ) }>+</button>
				<span class="b-sq-cap" style="color: var(--b-faint)">Add</span></div>` }
			${ !needle && toBase && usedSlots >= SLOTS && html`<div class="b-sq-cell" role="listitem">
				<div class="m-full" title="Your base is full. Switch one out to make room, or add a new one to storage.">
					<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2" /></svg><b>Full</b></div>
				<span class="b-sq-cap" style="color: var(--b-faint)">${ usedSlots } / ${ SLOTS } slots</span></div>` }
		</div>
	</section>`;

	return html`<div class="b-root m-root">
		<div class="b-beta-head"><h2 style="margin: 0">My Brainrots</h2><span class="b-badge">BETA</span>
			<span class="m-count">${ named.length } ${ named.length === 1 ? 'brainrot' : 'brainrots' } · ${ inBase.length } in your base</span></div>
		<p class="site-beta b-mode"><span class="site-beta-tag">BETA</span> You're using the new pages. <a href="#collection" onClick=${ ( e ) => {
			e.preventDefault();
			onClassic();
		} }>Switch back to classic</a> any time.</p>
		${ data.blocked && html`<p class="m-over">Your saved list was saved by a newer version or couldn't be read, so changes here won't be saved. The classic page has the details.</p>` }
		${ !profile.saved && !nudgeOff && html`<div class="m-nudge"><span>Add your rebirth, indexes and VIP so the earnings are exact.</span>
			<a href="#collection" onClick=${ ( e ) => {
				e.preventDefault();
				onStats();
			} }>My stats</a>
			<button type="button" class="m-icon-btn" aria-label="Hide this" onClick=${ () => setNudgeOff( true ) }><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg></button></div>` }
		<div class=${ wide ? 'm-top m-top-wide' : 'm-top' }>
			${ summary }
			${ wide && html`<div class="m-side">
				${ cur ? html`<div class="m-float">${ editor }</div>` : html`<button type="button" class="m-addbig" onClick=${ () => add( true ) }>
					<span aria-hidden="true">+</span><b>Add a brainrot</b><small>Or tap one of yours to change it.</small></button>` }
			</div>` }
		</div>
		<div class="m-tools">
			<label class="m-search"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="2" /><path d="M10.5 10.5L14 14" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
				<input type="search" value=${ q } onInput=${ ( e ) => setQ( e.currentTarget.value ) } placeholder="Find one of yours" aria-label="Find one of your brainrots" /></label>
			<div class="m-chips" role="group" aria-label="Sort by"><span class="m-sort-label">Sort</span>
				${ SORTS.map( ( s ) => html`<button type="button" class="m-chip" aria-pressed=${ sort === s[ 0 ] } onClick=${ () => setSort( s[ 0 ] ) }>${ s[ 1 ] }</button>` ) }</div>
		</div>
		${ sort === 'next' && html`<p class="m-sort-note"><b>Next goal</b> is what it <b>costs</b> to upgrade each brainrot, not what it earns or sells for:
			the cash to level it to ${ D.maxLevel }, or if it's already at ${ D.maxLevel }, to evolve it and level it back to ${ D.maxLevel } (evolving drops it to level 1). Cheapest first.</p>` }
		${ tips }
		${ section( 'In your base', 'm-h-base', inBase.length + ' / ' + SLOTS + ' slots · ' + fmt( now ) + '/s', overBy ? 'var(--b-orange)' : 'var(--b-muted)', baseList, true, zb,
			needle ? 'None of your base matches.' : 'Nothing in your base yet. Tap one in storage and switch on “In my base”.' ) }
		${ section( 'In storage', 'm-h-store', stored.length + ( stored.length === 1 ? ' brainrot' : ' brainrots' ), 'var(--b-muted)', storeList, false, zs,
			needle ? 'Nothing in storage matches.' : 'Storage is empty.' ) }
		<p class="b-foot">Your brainrots are kept on this device only (Profile › My stats can copy them to another). Something off in the beta? <a href="https://fortnite-creator-islands.fandom.com/wiki/Message_Wall:Aleseea">Tell us on the wiki</a>.</p>
	</div>`;
}

export function mountMyBrainrots( node, props ) {
	render( html`<${ MyBrainrots } ...${ props } />`, node );
}
