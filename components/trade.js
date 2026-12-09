/* "Is this trade fair?": what each side earns, the verdict, and the reasons behind it.
   The page works the trade out; this lays it out.
   Props:
     give, get  { names, now, max }  e.g. { names: 'A, C', now: '$1.2B/s', max: '$40T/s' }
     lines      the verdict lines [{ text, color }]
     take, pass the reasons to take it / to pass (text)
     whyOpen    whether "Why?" starts open;  onWhy( open ) to remember it */
import { html, render } from 'ffb/ui';
import { Fold } from 'ffb/fold';

function Side( { label, color, s } ) {
	return html`<div class="b-side-line"><b style=${ { color } }>${ label }:</b> ${ s.names }<br />
		<span style=${ { color: 'var(--b-soft)' } }>${ s.now } today · ${ s.max } maxed</span></div>`;
}

function Reasons( { title, color, list } ) {
	return list.length > 0 && html`<div><b style=${ { color } }>${ title }</b><ul>${ list.map( ( t ) => html`<li>${ t }</li>` ) }</ul></div>`;
}

export function TradeCheck( { give, get, lines, take, pass, whyOpen, onWhy } ) {
	return html`<section class="b-section"><h2>Is this trade fair?</h2>
		<${ Side } label="I give" color="var(--b-orange)" s=${ give } />
		<${ Side } label="I get" color="var(--b-blue)" s=${ get } />
		<div class="b-verdict">${ lines.map( ( l ) => html`<div style=${ { color: l.color } }>${ l.text }</div>` ) }</div>
		${ take.length + pass.length > 0 && html`<div class="b-folds">
			<${ Fold } title=${ 'Why? ' + take.length + ' to take · ' + pass.length + ' to pass' } open=${ whyOpen } onToggle=${ onWhy }>
				<div class="b-reasons" style=${ { display: 'flex', flexDirection: 'column', gap: '10px' } }>
					<${ Reasons } title="Reasons to take it" color="var(--b-blue)" list=${ take } />
					<${ Reasons } title="Reasons to pass" color="var(--b-orange)" list=${ pass } />
					<p style=${ { margin: 0, color: 'var(--b-faint)' } }>The verdict counts income only. What these could pass on in the Fuse or Mutation Machine isn't priced in.</p>
				</div>
			<//>
		</div>` }
	</section>`;
}

// for plain (non-module) pages like beta.js: draw it into a node, updating in place
export function mountTradeCheck( node, props ) {
	render( html`<${ TradeCheck } ...${ props } />`, node );
}
