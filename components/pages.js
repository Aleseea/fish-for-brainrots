/* The pages' frames: each page's title, intro and links, with the slots the calculators fill.
   The calculators themselves are still the wiki's script (calc.js, put in by app.js), the
   Workshop (fuze.js, craft.js) and the Value beta (beta.js); they find their slots by id, so
   the ids here must stay. Those scripts also add their own pieces beside the slots, so
   nothing inside a page is drawn or hidden conditionally except at the very top (Preact
   would place it relative to whatever is there).

   Pages props:
     page  the page showing (shell.js) */
import { html } from 'ffb/ui';
import { useState, useEffect } from 'preact/hooks';
import { CodesPage } from 'ffb/codes';

const WIKI = 'https://fortnite-creator-islands.fandom.com/wiki/';

function Panel( { id, on, children } ) {
	return html`<section class="site-panel" id=${ 'panel-' + id } role="tabpanel" aria-labelledby=${ 'tab-' + id } hidden=${ !on }>${ children }</section>`;
}

// Profile = My Collection + What can I catch? under one hotbar slot, with tabs at the top of
// both (user, 2026-10-23)
function ProfileTabs( { page } ) {
	return html`<div class="ffb-base-nav mk-profile-tabs" role="group" aria-label="Profile">
		${ [ [ 'My Collection', 'collection' ], [ 'What can I catch?', 'catch' ] ].map( ( [ label, id ] ) => html`<button type="button" key=${ id }
			class=${ 'ffb-base-tab' + ( page === id ? ' ffb-base-tab-on' : '' ) } aria-pressed=${ page === id ? 'true' : 'false' }
			onClick=${ () => {
		location.hash = '#' + id;
		window.scrollTo( 0, 0 );
	} }>${ label }</button>` ) }
	</div>`;
}

/** My Collection's own section that starts with `label` (calc.js draws them). */
function section( label ) {
	return Array.prototype.filter.call( document.querySelectorAll( '#slot-collection .ffb-base-tab' ),
		( b ) => b.textContent.trim().indexOf( label ) === 0 )[ 0 ];
}
function hasStats() {
	try {
		return !!localStorage.getItem( 'ffb-profile' );
	} catch ( e ) {
		return true;
	}
}
/**
 * No stats saved yet: Profile opens on My stats first, with a note and a way on to the
 * brainrots (user, 2026-10-23).
 */
function FirstVisit( { on } ) {
	const [ show, setShow ] = useState( false );
	useEffect( () => {
		if ( !on || hasStats() ) {
			return undefined;
		}
		// the planner builds once the wiki's figures arrive
		let tries = 0, t = null;
		const look = () => {
			const ms = section( 'My stats' );
			if ( !ms ) {
				if ( ++tries < 40 ) {
					t = setTimeout( look, 250 );
				}
				return;
			}
			ms.click();
			setShow( true );
		};
		t = setTimeout( look, 0 );
		return () => clearTimeout( t );
	}, [ on ] );
	if ( !show ) {
		return null;
	}
	return html`<div class="mk-stats-first"><strong>Start with your stats.</strong> Your rebirth, indexes, VIP and Fishing Skill are used across the site, in the upgrade plan, your earnings and the catch odds.
		<button type="button" class="ffb-calc-chip" onClick=${ () => {
		try {
			if ( !localStorage.getItem( 'ffb-profile' ) ) {
				localStorage.setItem( 'ffb-profile', '{}' );
			}
		} catch ( e ) {}
		const b = section( 'Brainrots' );
		if ( b ) {
			b.click();
		}
		setShow( false );
	} }>Done, show my brainrots</button></div>`;
}

// the Value page's brainrot picker: app.js swaps the dropdown for the searchable picker and
// moves both into the calculator's box, so they're plain HTML Preact never touches again
const PICK = { __html: '<label class="site-pick-label" for="pick">Brainrot</label><select class="site-pick" id="pick"></select>' };

export function Pages( { page, status } ) {
	const on = ( id ) => page === id;
	return html`
		<p class=${ 'site-status' + ( status.error ? ' site-status-error' : '' ) } id="status" hidden=${ !status.text }>${ status.text }</p>

		<${ Panel } id="trade" on=${ on( 'trade' ) }>
			<h2>Trade calculator</h2>
			<p class="site-intro">Is a trade fair? Put up to 6 brainrots on each side, exactly as they are (evolution, level, mutation and traits), to see what each side earns per second today, what each could earn once fully upgraded, and a verdict.</p>
			<p class="site-warning">⚠️ <strong>Watch out for scams.</strong> Check the other player first (the <code>/check</code> command in the Fish for Brainrots Discord), record the trade, and make sure the items are the ones you agreed on. <a href=${ WIKI + 'Fish_for_Brainrots_-_Trading' }>More safety tips on the wiki</a>.</p>
			<p class="site-beta"><span class="site-beta-tag">BETA</span> <a href="#beta-trade">Try the new trade page</a>: sort your brainrots into I give and I get, with the reasons behind the verdict. You can switch back to this page any time.</p>
			<div class="site-slot" id="slot-trade"></div>
			<p class="site-more">Trading rules and safety tips: <a href=${ WIKI + 'Fish_for_Brainrots_-_Trading' }>Trading on the wiki</a>.</p>
		</${ Panel }>

		<${ Panel } id="fuze" on=${ on( 'fuze' ) }>
			<h2>Workshop</h2>
			<div id="craft" hidden></div>
			<div id="fuze-wrap">
				<p class="site-intro">Find the mixes that give the brainrot you want, or try 4 brainrots and see what could come out. Worked out from 81 machine screens (October 2026), Admin Fuse included: the outcomes and odds match the machine exactly.</p>
				<div id="ffz"><p class="site-status">Loading the brainrots from the wiki…</p></div>
				<p class="site-more">How fusing works: <a href=${ WIKI + 'Fish_for_Brainrots_-_Machines#Fuse_Machine' }>Machines on the wiki</a>.</p>
			</div>
		</${ Panel }>

		<${ Panel } id="value" on=${ on( 'value' ) }>
			<h2>Value calculator</h2>
			<p class="site-intro">Pick a brainrot, then its mutation, traits, evolution and level, to see exactly what it earns and is worth.</p>
			<p class="site-beta"><span class="site-beta-tag">BETA</span> <a href="#beta-value">Try the new Value page</a>: compare several brainrots side by side, with upgrade costs and trade checks on one page. You can switch back to this page any time.</p>
			<div class="site-pick-home" dangerouslySetInnerHTML=${ PICK }></div>
			<div class="site-slot" id="slot-value"></div>
			<p class="site-more" id="value-more"></p>
		</${ Panel }>

		<${ Panel } id="beta" on=${ on( 'beta' ) }>
			<div class="b-root">
				<div class="b-beta-head"><h2 style="margin: 0">Brainrot Value</h2><span class="b-badge">BETA</span><span id="b-trade-slot" class="b-trade-slot"></span></div>
				<p class="site-intro" style="margin: 0">A new page we're trying out: compare your brainrots side by side, see what upgrades cost, and check trades, all in one place.</p>
				<p class="site-beta b-mode" id="b-mode"></p>
				<p class="b-status" id="b-status">Loading the latest figures from the wiki…</p>
				<div id="b-app"></div>
				<p class="b-foot">Your brainrots here are kept on this device only. Something off in the beta? <a href=${ WIKI + 'Message_Wall:Aleseea' }>Tell us on the wiki</a>.</p>
			</div>
		</${ Panel }>

		<${ Panel } id="catch" on=${ on( 'catch' ) }>
			<${ ProfileTabs } page=${ page } />
			<h2>What can I catch?</h2>
			<p class="site-intro">Enter your Fishing Skill, rod and potion (and any server or event luck) to see the chance of each rarity on every catch.</p>
			<div class="site-slot" id="slot-catch"></div>
			<p class="site-more">How skill and luck work: <a href=${ WIKI + 'Fish_for_Brainrots_-_Fishing_Skill' }>Fishing Skill on the wiki</a>.</p>
		</${ Panel }>

		<${ CodesPage } on=${ on( 'codes' ) } />

		<${ Panel } id="collection" on=${ on( 'collection' ) }>
			<${ ProfileTabs } page=${ page } />
			<${ FirstVisit } on=${ on( 'collection' ) } />
			<div class="site-slot" id="slot-collection"></div>
		</${ Panel }>`;
}

/** The island behind the page: the volcano, palm trees and ground (game.css draws them). */
const LEAF = '<g><path d="M0 0 C10 -10 26 -10 38 4 C26 -2 12 0 0 6 Z" fill="#00b81a"/><path d="M0 0 C10 -10 26 -10 38 4 C26 -4 12 -4 0 2 Z" fill="#21e02e"/><path d="M2 1 C14 -5 26 -5 36 3" stroke="#0a8a1a" stroke-width="1" fill="none"/></g>';
const PALM = '<svg class="mk-palm-svg" viewBox="0 0 90 120" aria-hidden="true"><path d="M38 120 C40 95 44 70 52 40 L58 41 C52 70 49 95 50 120 Z" fill="#c96f12"/><path d="M38 120 C40 95 44 70 52 40 L55 40.5 C49 70 45 95 44 120 Z" fill="#f29a32"/>' +
	[ [ 40.0, 112 ], [ 41.9, 101 ], [ 43.6, 90 ], [ 45.2, 79 ], [ 46.8, 68 ], [ 48.2, 57 ], [ 49.6, 46 ] ].map( ( [ x, y ] ) =>
		'<path d="M' + x.toFixed( 1 ) + ' ' + y.toFixed( 1 ) + ' q4 2 8 0" stroke="#a85a0c" stroke-width="1.6" fill="none" stroke-linecap="round"/>' ).join( '' ) +
	'<g transform="translate(55 38)">' + [ -200, -160, -115, -65, -20, 20 ].map( ( r ) => LEAF.replace( '<g>', '<g transform="rotate(' + r + ')">' ) ).join( '' ) +
	'<circle cx="-2" cy="6" r="3.6" fill="#7a4a1a"/><circle cx="4" cy="7" r="3.4" fill="#8c5520"/></g></svg>';
const SMOKE = [ [ 0, -6 ], [ 1.1, 8 ], [ 2.2, -2 ], [ 3.3, 10 ], [ 4.4, -9 ], [ 5.5, 4 ] ];
const PALMS = [ [ '', 10 ], [ ' mk-palm-s mk-palm-flip', 22 ], [ ' mk-palm-flip', 72 ], [ ' mk-palm-s', 84 ] ];

export function World() {
	return html`<div class="mk-world" aria-hidden="true">
		<div class="mk-volcano">
			<div class="mk-smoke">${ SMOKE.map( ( [ d, x ], i ) => html`<i key=${ i } style=${ { '--d': d + 's', '--x': x + 'px' } }></i>` ) }</div>
			<div class="mk-cone"></div>
			<div class="mk-lava mk-lava-1"></div>
			<div class="mk-lava mk-lava-2"></div>
		</div>
		${ PALMS.map( ( [ cls, left ], i ) => html`<div key=${ i } class=${ 'mk-palm' + cls } style=${ { left: left + '%' } } dangerouslySetInnerHTML=${ { __html: PALM } }></div>` ) }
		<div class="mk-ground"></div>
	</div>`;
}

export function Footer() {
	return html`<footer class="site-foot">
		<p class="site-fan"><strong>Fan-made site, not official.</strong> It isn't made by, affiliated with or endorsed by Pandvil (the creator of Fish for Brainrots) or Epic Games.</p>
		<p class="site-more">More fan-made tools: <a href="https://brainrots.games/">brainrots.games</a> lets you track the brainrots you have indexed and share a list of the brainrots you still need with others.</p>
		<p>Every figure comes live from the <a href=${ WIKI + 'Fish_for_Brainrots' }>Fortnite Creator Islands Wiki</a>, which also has the formulas and a page for every brainrot.
			Fish for Brainrots is a Fortnite island by <a href=${ WIKI + 'Pandvil' }>Pandvil</a>.</p>
		<p class="site-report">Numbers look wrong, or have an in-game reading to share? <a href=${ WIKI + 'Message_Wall:Aleseea' }>Tell us on the wiki</a>. A brainrot's income, mutation, traits, level and evolution are all we need.</p>
		<p class="site-privacy">Visits are counted anonymously with <a href="https://www.goatcounter.com/">GoatCounter</a>: no cookies and nothing personal. Your collection never leaves this device.</p>
	</footer>`;
}
