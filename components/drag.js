/* Dragging squares between groups on a computer (the trade's I give / I get / Not in the
   trade, My Brainrots' base and storage). Touch screens tap instead.
   const d = useDragMove();
     d.drag             the id being dragged, or null;  d.over: the group it's over
     d.start( e, id )   from a square's onDragStart: carries the id, drags the whole square
     d.end()            from onDragEnd
     d.zone( key, accepts, onDrop( id ) )    handlers for a group ({ onDragOver, onDragLeave, onDrop })
     d.target( accepts, onDrop( id ) )       handlers for dropping on one square (inside a group) */
import { useState } from 'preact/hooks';

export function useDragMove() {
	const [ drag, setDrag ] = useState( null );
	const [ over, setOver ] = useState( null );
	const end = () => {
		setDrag( null );
		setOver( null );
	};
	const start = ( e, id ) => {
		const dt = e.dataTransfer, box = e.currentTarget;
		if ( dt ) {
			dt.effectAllowed = 'move';
			dt.setData( 'text/plain', String( id ) );
			// the whole square follows the pointer, held where it was grabbed
			if ( dt.setDragImage && box && box.getBoundingClientRect ) {
				const b = box.getBoundingClientRect();
				dt.setDragImage( box, Math.round( e.clientX - b.left ), Math.round( e.clientY - b.top ) );
			}
		}
		setDrag( id );
	};
	const zone = ( key, accepts, onDrop ) => ( {
		onDragOver: ( e ) => {
			if ( drag === null || !accepts ) {
				return;
			}
			e.preventDefault();
			if ( over !== key ) {
				setOver( key );
			}
		},
		onDragLeave: ( e ) => {
			if ( over === key && !( e.relatedTarget && e.currentTarget.contains( e.relatedTarget ) ) ) {
				setOver( null );
			}
		},
		onDrop: ( e ) => {
			if ( drag === null || !accepts ) {
				return;
			}
			e.preventDefault();
			const id = drag;
			end();
			onDrop( id );
		}
	} );
	const target = ( accepts, onDrop ) => ( drag === null || !accepts ? {} : {
		onDragOver: ( e ) => e.preventDefault(),
		onDrop: ( e ) => {
			e.preventDefault();
			e.stopPropagation();
			const id = drag;
			end();
			onDrop( id );
		}
	} );
	return { drag, over, start, end, zone, target };
}
