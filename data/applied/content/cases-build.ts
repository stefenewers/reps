import type { AppliedCase } from '@/data/applied/types'
import type { TestCase } from '@/lib/types'

/**
 * Progressive builds B01–B04 (P10 practical assessment): one editable module, requirements revealed one stage at a
 * time, cumulative checks. Each check runs one function of the case's hidden check module (`case_test`), so a failure
 * shows the check's own message. All data is synthetic.
 */

const md = (...lines: string[]) => lines.join('\n')

/** One hidden test function as a named check. */
const ct = (mod: string, fn: string, name: string): TestCase => ({ name, call: `case_test('${mod}', '${fn}')`, expected: "'PASS'" })

// ── B01 Parcel service ────────────────────────────────────────────────────────

const B01_STARTER = `"""Parcel service. Requirements arrive one stage at a time: keep every earlier stage passing."""


class ValidationError(Exception):
    """Bad input: the caller must change the request."""


class NotFound(Exception):
    """No parcel with that id."""


class ParcelService:
    def __init__(self):
        pass

    def create(self, sender, recipient, weight_kg):
        """Stage 1: validate, store and return the new parcel as a dict."""
        raise NotImplementedError

    def get(self, parcel_id):
        """Stage 1: return the stored parcel, or raise NotFound."""
        raise NotImplementedError
`

const B01_SOLUTION = `"""Parcel service (all four stages)."""
from datetime import datetime, timezone


class ValidationError(Exception):
    """Bad input: the caller must change the request."""


class NotFound(Exception):
    """No parcel with that id."""


class InvalidTransition(Exception):
    """The status change is not allowed from the current status."""


STATUSES = {'created', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'cancelled'}

ALLOWED = {
    'created': {'picked_up', 'cancelled'},
    'picked_up': {'in_transit'},
    'in_transit': {'out_for_delivery'},
    'out_for_delivery': {'delivered', 'in_transit'},
    'delivered': set(),
    'cancelled': set(),
}

CARRIER_CODES = {
    'PICKED_UP': 'picked_up',
    'IN_TRANSIT': 'in_transit',
    'OUT_FOR_DELIVERY': 'out_for_delivery',
    'DELIVERED': 'delivered',
}

EVENT_FIELDS = ('event_id', 'tracking_id', 'status', 'occurred_at')


def _to_utc(text):
    try:
        moment = datetime.fromisoformat(text)
    except (TypeError, ValueError):
        raise ValidationError('occurred_at must be an ISO 8601 timestamp')
    if moment.tzinfo is None:
        raise ValidationError('occurred_at needs a UTC offset')
    return moment.astimezone(timezone.utc)


class ParcelService:
    def __init__(self):
        self._parcels = {}
        self._next = 1
        self._seen_events = set()

    # Stage 1
    def create(self, sender, recipient, weight_kg):
        for name, value in (('sender', sender), ('recipient', recipient)):
            if not isinstance(value, str) or not value.strip():
                raise ValidationError(name + ' is required')
        if isinstance(weight_kg, bool) or not isinstance(weight_kg, (int, float)):
            raise ValidationError('weight_kg must be a number')
        if not 0 < weight_kg <= 30:
            raise ValidationError('weight_kg must be more than 0 and at most 30')
        parcel_id = 'P' + str(self._next)
        self._next += 1
        parcel = {
            'id': parcel_id,
            'sender': sender.strip(),
            'recipient': recipient.strip(),
            'weight_kg': weight_kg,
            'status': 'created',
            'history': ['created'],
            'last_event_at': None,
        }
        self._parcels[parcel_id] = parcel
        return dict(parcel, history=list(parcel['history']))

    def get(self, parcel_id):
        if parcel_id not in self._parcels:
            raise NotFound(parcel_id)
        parcel = self._parcels[parcel_id]
        return dict(parcel, history=list(parcel['history']))

    # Stage 2
    def update_status(self, parcel_id, new_status):
        if new_status not in STATUSES:
            raise ValidationError('unknown status ' + str(new_status))
        if parcel_id not in self._parcels:
            raise NotFound(parcel_id)
        parcel = self._parcels[parcel_id]
        if new_status not in ALLOWED[parcel['status']]:
            raise InvalidTransition(parcel['status'] + ' -> ' + new_status)
        parcel['status'] = new_status
        parcel['history'].append(new_status)
        return self.get(parcel_id)

    # Stages 3 and 4
    def process_event(self, event):
        missing = [f for f in EVENT_FIELDS if not event.get(f)]
        if missing:
            raise ValidationError('missing ' + ', '.join(missing))
        occurred = _to_utc(event['occurred_at'])
        if event['tracking_id'] not in self._parcels:
            raise NotFound(event['tracking_id'])
        if event['event_id'] in self._seen_events:
            return 'duplicate'
        self._seen_events.add(event['event_id'])
        parcel = self._parcels[event['tracking_id']]
        target = CARRIER_CODES.get(event['status'])
        if target is None:
            return 'ignored'
        last = parcel['last_event_at']
        if last is not None and occurred < datetime.fromisoformat(last):
            return 'stale'
        try:
            self.update_status(parcel['id'], target)
        except InvalidTransition:
            return 'rejected'
        parcel['last_event_at'] = occurred.isoformat()
        return 'applied'
`

const B01_CHECKS = `import parcels.service as m


def _raises(exc_name, fn, *args):
    exc = getattr(m, exc_name, None)
    assert exc is not None, 'define ' + exc_name + ' in parcels/service.py'
    try:
        fn(*args)
    except exc:
        return
    except Exception as e:
        raise AssertionError('expected ' + exc_name + ', got ' + type(e).__name__ + ': ' + str(e))
    raise AssertionError('expected ' + exc_name + ', but nothing was raised')


def _ev(event_id, tracking_id, status, occurred_at):
    return {'event_id': event_id, 'tracking_id': tracking_id, 'status': status, 'occurred_at': occurred_at}


# Stage 1
def test_create_returns_parcel():
    svc = m.ParcelService()
    p = svc.create('Ada', 'Grace', 2.5)
    assert p['id'] == 'P1', 'first id should be P1, got ' + repr(p.get('id'))
    assert p['status'] == 'created', 'new parcels start as created'
    assert (p['sender'], p['recipient'], p['weight_kg']) == ('Ada', 'Grace', 2.5)


def test_get_returns_stored_parcel():
    svc = m.ParcelService()
    svc.create('Ada', 'Grace', 1)
    p2 = svc.create('  Lin ', 'Sam', 30)
    assert p2['id'] == 'P2', 'ids count up: P1, P2, ...'
    got = svc.get('P2')
    assert (got['sender'], got['recipient'], got['weight_kg'], got['status']) == ('Lin', 'Sam', 30, 'created'), 'names are stored trimmed; got ' + repr(got)


def test_create_validation():
    svc = m.ParcelService()
    for bad in (0, -1, 30.5, '5', None):
        _raises('ValidationError', svc.create, 'Ada', 'Grace', bad)
    _raises('ValidationError', svc.create, 'Ada', '   ', 1)
    _raises('ValidationError', svc.create, '', 'Grace', 1)
    assert svc.create('Ada', 'Grace', 1)['id'] == 'P1', 'a rejected create must not use up an id'


def test_get_unknown_raises_not_found():
    svc = m.ParcelService()
    _raises('NotFound', svc.get, 'P1')
    svc.create('Ada', 'Grace', 1)
    _raises('NotFound', svc.get, 'P99')


def test_services_do_not_share_state():
    a = m.ParcelService()
    a.create('Ada', 'Grace', 1)
    b = m.ParcelService()
    assert b.create('Lin', 'Sam', 1)['id'] == 'P1', 'each ParcelService starts empty (keep state on self, not on the class)'
    _raises('NotFound', b.get, 'P2')


# Stage 2
def test_happy_path_and_history():
    svc = m.ParcelService()
    svc.create('Ada', 'Grace', 1)
    for s in ('picked_up', 'in_transit', 'out_for_delivery', 'delivered'):
        p = svc.update_status('P1', s)
        assert p['status'] == s
    assert svc.get('P1')['history'] == ['created', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered']


def test_skipping_a_step_is_rejected():
    svc = m.ParcelService()
    svc.create('Ada', 'Grace', 1)
    _raises('InvalidTransition', svc.update_status, 'P1', 'delivered')
    p = svc.get('P1')
    assert p['status'] == 'created' and p['history'] == ['created'], 'a rejected change must leave the parcel untouched'


def test_final_states_and_cancel_rule():
    svc = m.ParcelService()
    svc.create('Ada', 'Grace', 1)
    svc.update_status('P1', 'cancelled')
    _raises('InvalidTransition', svc.update_status, 'P1', 'picked_up')
    svc.create('Lin', 'Sam', 1)
    svc.update_status('P2', 'picked_up')
    _raises('InvalidTransition', svc.update_status, 'P2', 'cancelled')
    for s in ('in_transit', 'out_for_delivery', 'delivered'):
        svc.update_status('P2', s)
    _raises('InvalidTransition', svc.update_status, 'P2', 'in_transit')


def test_failed_attempt_and_bad_input():
    svc = m.ParcelService()
    svc.create('Ada', 'Grace', 1)
    for s in ('picked_up', 'in_transit', 'out_for_delivery', 'in_transit', 'out_for_delivery'):
        svc.update_status('P1', s)
    _raises('ValidationError', svc.update_status, 'P1', 'lost')
    _raises('NotFound', svc.update_status, 'P9', 'picked_up')


# Stage 3
def test_event_applied():
    svc = m.ParcelService()
    svc.create('Ada', 'Grace', 1)
    r = svc.process_event(_ev('e1', 'P1', 'PICKED_UP', '2026-12-03T09:15:00+01:00'))
    assert r == 'applied', 'expected applied, got ' + repr(r)
    assert svc.get('P1')['status'] == 'picked_up'


def test_last_event_at_is_utc():
    svc = m.ParcelService()
    svc.create('Ada', 'Grace', 1)
    svc.process_event(_ev('e1', 'P1', 'PICKED_UP', '2026-12-03T09:15:00+01:00'))
    got = svc.get('P1')['last_event_at']
    assert got == '2026-12-03T08:15:00+00:00', 'last_event_at should be the UTC ISO string, got ' + repr(got)


def test_unmapped_and_invalid_events():
    svc = m.ParcelService()
    svc.create('Ada', 'Grace', 1)
    assert svc.process_event(_ev('e1', 'P1', 'LABEL_PRINTED', '2026-12-03T08:00:00+00:00')) == 'ignored'
    assert svc.process_event(_ev('e2', 'P1', 'DELIVERED', '2026-12-03T09:00:00+00:00')) == 'rejected'
    p = svc.get('P1')
    assert p['status'] == 'created' and p['last_event_at'] is None, 'ignored and rejected events change nothing'


def test_event_validation():
    svc = m.ParcelService()
    svc.create('Ada', 'Grace', 1)
    _raises('ValidationError', svc.process_event, {'event_id': 'e1', 'tracking_id': 'P1', 'status': 'PICKED_UP'})
    _raises('ValidationError', svc.process_event, _ev('e2', 'P1', 'PICKED_UP', '2026-12-03T09:15:00'))
    _raises('ValidationError', svc.process_event, _ev('e3', 'P1', 'PICKED_UP', 'yesterday'))
    _raises('NotFound', svc.process_event, _ev('e4', 'P7', 'PICKED_UP', '2026-12-03T09:15:00+00:00'))
    assert svc.get('P1')['status'] == 'created'


# Stage 4
def test_duplicate_event():
    svc = m.ParcelService()
    svc.create('Ada', 'Grace', 1)
    e = _ev('e1', 'P1', 'PICKED_UP', '2026-12-03T09:00:00+00:00')
    assert svc.process_event(e) == 'applied'
    r = svc.process_event(dict(e))
    assert r == 'duplicate', 'a redelivered event_id should return duplicate, got ' + repr(r)
    assert svc.get('P1')['history'] == ['created', 'picked_up']


def test_late_event_is_stale():
    svc = m.ParcelService()
    svc.create('Ada', 'Grace', 1)
    svc.update_status('P1', 'picked_up')
    svc.update_status('P1', 'in_transit')
    assert svc.process_event(_ev('e2', 'P1', 'OUT_FOR_DELIVERY', '2026-12-03T11:00:00+00:00')) == 'applied'
    r = svc.process_event(_ev('e1', 'P1', 'IN_TRANSIT', '2026-12-03T10:00:00+00:00'))
    assert r == 'stale', 'an event older than the last applied one should return stale, got ' + repr(r)
    assert svc.get('P1')['status'] == 'out_for_delivery'


def test_stale_compares_instants_not_strings():
    svc = m.ParcelService()
    svc.create('Ada', 'Grace', 1)
    svc.update_status('P1', 'picked_up')
    svc.update_status('P1', 'in_transit')
    assert svc.process_event(_ev('e1', 'P1', 'OUT_FOR_DELIVERY', '2026-12-03T10:00:00+00:00')) == 'applied'
    # 10:30 at +01:00 is 09:30 UTC: earlier, even though the text looks later.
    r = svc.process_event(_ev('e2', 'P1', 'IN_TRANSIT', '2026-12-03T10:30:00+01:00'))
    assert r == 'stale', 'compare moments in UTC, not timestamp strings; got ' + repr(r)


def test_replaying_a_batch_is_safe():
    batch = [
        _ev('e1', 'P1', 'PICKED_UP', '2026-12-03T08:00:00+00:00'),
        _ev('e2', 'P1', 'IN_TRANSIT', '2026-12-03T09:00:00+00:00'),
        _ev('e2', 'P1', 'IN_TRANSIT', '2026-12-03T09:00:00+00:00'),
        _ev('e3', 'P1', 'OUT_FOR_DELIVERY', '2026-12-03T12:00:00+02:00'),
        _ev('e4', 'P1', 'DELIVERED', '2026-12-03T10:45:00+00:00'),
    ]
    svc = m.ParcelService()
    svc.create('Ada', 'Grace', 1)
    first = [svc.process_event(dict(e)) for e in batch]
    assert first == ['applied', 'applied', 'duplicate', 'applied', 'applied'], 'first pass: ' + repr(first)
    again = [svc.process_event(dict(e)) for e in batch]
    assert again == ['duplicate'] * 5, 'a full replay must change nothing: ' + repr(again)
    p = svc.get('P1')
    assert p['status'] == 'delivered' and len(p['history']) == 5
    assert p['last_event_at'] == '2026-12-03T10:45:00+00:00'
`

const b01 = (fn: string, name: string) => ct('_checks_b01', fn, name)

// ── B02 Room booking ──────────────────────────────────────────────────────────

const B02_STARTER = `"""Meeting-room bookings. Requirements arrive one stage at a time: keep every earlier stage passing."""


class ValidationError(Exception):
    """Bad input."""


class NotFound(Exception):
    """Unknown room or booking."""


class BookingSystem:
    def __init__(self):
        pass

    def add_room(self, room_id, capacity):
        raise NotImplementedError

    def book(self, room_id, user, start, end, people):
        """start and end are 'HH:MM' strings on the same day. Return the booking as a dict."""
        raise NotImplementedError

    def get(self, booking_id):
        raise NotImplementedError
`

const B02_SOLUTION = `"""Room booking (all four stages)."""


class ValidationError(Exception):
    """Bad input."""


class NotFound(Exception):
    """Unknown room or booking."""


class Conflict(Exception):
    """The room is not free for that time."""


class Forbidden(Exception):
    """The user may not do that."""


BUFFER = 15
LARGE = 10


def to_minutes(text):
    """'HH:MM' -> minutes since midnight."""
    if not isinstance(text, str) or len(text) != 5 or text[2] != ':':
        raise ValidationError('time must look like HH:MM')
    hh, mm = text[:2], text[3:]
    if not (hh.isdigit() and mm.isdigit()):
        raise ValidationError('time must look like HH:MM')
    h, m = int(hh), int(mm)
    if h > 23 or m > 59:
        raise ValidationError('time out of range')
    return h * 60 + m


def to_text(minutes):
    return str(minutes // 60).zfill(2) + ':' + str(minutes % 60).zfill(2)


class BookingSystem:
    def __init__(self):
        self._rooms = {}
        self._bookings = {}
        self._next = 1

    # Stage 1
    def add_room(self, room_id, capacity):
        if not isinstance(capacity, int) or isinstance(capacity, bool) or capacity < 1:
            raise ValidationError('capacity must be a positive whole number')
        if room_id in self._rooms:
            raise ValidationError('room ' + room_id + ' already exists')
        self._rooms[room_id] = capacity

    def book(self, room_id, user, start, end, people):
        if room_id not in self._rooms:
            raise NotFound(room_id)
        s, e = to_minutes(start), to_minutes(end)
        if s >= e:
            raise ValidationError('start must be before end')
        if not isinstance(people, int) or isinstance(people, bool) or people < 1:
            raise ValidationError('people must be at least 1')
        if people > self._rooms[room_id]:
            raise ValidationError('room ' + room_id + ' holds ' + str(self._rooms[room_id]))
        gap = self._gap(room_id)
        for b in self._active(room_id):
            if s < b['_end'] + gap and b['_start'] < e + gap:
                raise Conflict(room_id + ' is taken ' + b['start'] + '-' + b['end'])
        booking_id = 'B' + str(self._next)
        self._next += 1
        self._bookings[booking_id] = {
            'id': booking_id, 'room_id': room_id, 'user': user, 'start': start, 'end': end,
            'people': people, 'status': 'confirmed', '_start': s, '_end': e,
        }
        return self.get(booking_id)

    def get(self, booking_id):
        if booking_id not in self._bookings:
            raise NotFound(booking_id)
        return {k: v for k, v in self._bookings[booking_id].items() if not k.startswith('_')}

    # Stage 2
    def cancel(self, booking_id, user):
        if booking_id not in self._bookings:
            raise NotFound(booking_id)
        b = self._bookings[booking_id]
        if b['user'] != user:
            raise Forbidden('only the person who booked can cancel')
        b['status'] = 'cancelled'
        return self.get(booking_id)

    def _active(self, room_id):
        return [b for b in self._bookings.values() if b['room_id'] == room_id and b['status'] == 'confirmed']

    # Stage 3
    def _gap(self, room_id):
        return BUFFER if self._rooms[room_id] >= LARGE else 0

    # Stage 4
    def free_slots(self, room_id, open_at, close_at):
        if room_id not in self._rooms:
            raise NotFound(room_id)
        lo, hi = to_minutes(open_at), to_minutes(close_at)
        if lo >= hi:
            raise ValidationError('open_at must be before close_at')
        gap = self._gap(room_id)
        busy = sorted((b['_start'] - gap, b['_end'] + gap) for b in self._active(room_id))
        out, cur = [], lo
        for s, e in busy:
            if s > cur:
                out.append((cur, min(s, hi)))
            cur = max(cur, e)
            if cur >= hi:
                break
        if cur < hi:
            out.append((cur, hi))
        return [(to_text(a), to_text(b)) for a, b in out if a < b]
`

const B02_CHECKS = `import booking.rooms as m


def _raises(exc_name, fn, *args):
    exc = getattr(m, exc_name, None)
    assert exc is not None, 'define ' + exc_name + ' in booking/rooms.py'
    try:
        fn(*args)
    except exc:
        return
    except Exception as e:
        raise AssertionError('expected ' + exc_name + ', got ' + type(e).__name__ + ': ' + str(e))
    raise AssertionError('expected ' + exc_name + ', but nothing was raised')


def _system():
    s = m.BookingSystem()
    s.add_room('small', 4)
    s.add_room('hall', 12)
    return s


# Stage 1
def test_book_and_get():
    s = _system()
    b = s.book('small', 'ana', '09:00', '10:00', 3)
    assert b['id'] == 'B1' and b['status'] == 'confirmed', 'got ' + repr(b)
    got = s.get('B1')
    assert (got['room_id'], got['user'], got['start'], got['end'], got['people']) == ('small', 'ana', '09:00', '10:00', 3)
    assert s.book('hall', 'bo', '09:00', '10:00', 10)['id'] == 'B2'


def test_room_rules():
    s = _system()
    _raises('ValidationError', s.add_room, 'small', 6)
    _raises('ValidationError', s.add_room, 'tiny', 0)
    _raises('NotFound', s.book, 'attic', 'ana', '09:00', '10:00', 1)
    _raises('ValidationError', s.book, 'small', 'ana', '09:00', '10:00', 5)
    _raises('ValidationError', s.book, 'small', 'ana', '09:00', '10:00', 0)


def test_time_validation():
    s = _system()
    _raises('ValidationError', s.book, 'small', 'ana', '10:00', '09:00', 1)
    _raises('ValidationError', s.book, 'small', 'ana', '10:00', '10:00', 1)
    for bad in ('9:00', '24:00', '09:60', 'noon', 900):
        _raises('ValidationError', s.book, 'small', 'ana', bad, '11:00', 1)
    assert s.book('small', 'ana', '09:00', '09:30', 1)['id'] == 'B1', 'rejected bookings must not use up ids'


def test_get_unknown_and_isolation():
    s = _system()
    _raises('NotFound', s.get, 'B1')
    other = m.BookingSystem()
    _raises('NotFound', other.book, 'small', 'ana', '09:00', '10:00', 1)


# Stage 2
def test_overlap_is_a_conflict():
    s = _system()
    s.book('small', 'ana', '09:00', '10:00', 2)
    _raises('Conflict', s.book, 'small', 'bo', '09:30', '10:30', 2)
    _raises('Conflict', s.book, 'small', 'bo', '08:00', '11:00', 2)
    _raises('Conflict', s.book, 'small', 'bo', '09:15', '09:45', 2)


def test_back_to_back_and_other_rooms_are_fine():
    s = _system()
    s.book('small', 'ana', '09:00', '10:00', 2)
    assert s.book('small', 'bo', '10:00', '11:00', 2)['id'] == 'B2', 'a booking may start exactly when another ends'
    assert s.book('small', 'cy', '08:00', '09:00', 2)['id'] == 'B3'
    assert s.book('hall', 'cy', '09:00', '10:00', 2)['id'] == 'B4', 'other rooms are independent'


def test_cancel_frees_the_slot():
    s = _system()
    s.book('small', 'ana', '09:00', '10:00', 2)
    assert s.cancel('B1', 'ana')['status'] == 'cancelled'
    assert s.book('small', 'bo', '09:00', '10:00', 2)['id'] == 'B2', 'a cancelled booking no longer blocks the room'


def test_only_the_owner_can_cancel():
    s = _system()
    s.book('small', 'ana', '09:00', '10:00', 2)
    _raises('Forbidden', s.cancel, 'B1', 'bo')
    assert s.get('B1')['status'] == 'confirmed'
    _raises('NotFound', s.cancel, 'B7', 'ana')


# Stage 3
def test_large_room_needs_buffer_after():
    s = _system()
    s.book('hall', 'ana', '09:00', '10:00', 8)
    _raises('Conflict', s.book, 'hall', 'bo', '10:00', '11:00', 8)
    _raises('Conflict', s.book, 'hall', 'bo', '10:14', '11:00', 8)
    assert s.book('hall', 'bo', '10:15', '11:00', 8)['id'] == 'B2'


def test_large_room_needs_buffer_before():
    s = _system()
    s.book('hall', 'ana', '09:00', '10:00', 8)
    _raises('Conflict', s.book, 'hall', 'bo', '08:00', '08:50', 8)
    assert s.book('hall', 'bo', '08:00', '08:45', 8)['id'] == 'B2'


def test_small_rooms_unchanged():
    s = _system()
    s.book('small', 'ana', '09:00', '10:00', 2)
    assert s.book('small', 'bo', '10:00', '11:00', 2)['id'] == 'B2', 'rooms under 10 seats keep back-to-back bookings'


def test_capacity_ten_is_large():
    s = m.BookingSystem()
    s.add_room('ten', 10)
    s.add_room('nine', 9)
    s.book('ten', 'ana', '09:00', '10:00', 1)
    s.book('nine', 'ana', '09:00', '10:00', 1)
    _raises('Conflict', s.book, 'ten', 'bo', '10:05', '10:30', 1)
    assert s.book('nine', 'bo', '10:00', '10:30', 1)['status'] == 'confirmed'


# Stage 4
def test_free_slots_empty_room():
    s = _system()
    assert s.free_slots('small', '08:00', '18:00') == [('08:00', '18:00')]


def test_free_slots_small_room():
    s = _system()
    s.book('small', 'ana', '10:00', '11:00', 2)
    s.book('small', 'bo', '09:00', '09:30', 2)
    s.book('small', 'cy', '11:00', '12:00', 2)
    assert s.free_slots('small', '08:00', '18:00') == [('08:00', '09:00'), ('09:30', '10:00'), ('12:00', '18:00')]


def test_free_slots_with_buffer_and_cancel():
    s = _system()
    s.book('hall', 'ana', '09:00', '10:00', 2)
    s.book('hall', 'bo', '13:00', '14:00', 2)
    s.cancel('B2', 'bo')
    assert s.free_slots('hall', '08:00', '12:00') == [('08:00', '08:45'), ('10:15', '12:00')]


def test_free_slots_edges():
    s = _system()
    s.book('small', 'ana', '07:00', '09:00', 2)
    s.book('small', 'bo', '17:00', '19:00', 2)
    assert s.free_slots('small', '08:00', '18:00') == [('09:00', '17:00')], 'bookings that cross opening or closing time are clipped'
    s.book('small', 'cy', '09:00', '17:00', 2)
    assert s.free_slots('small', '08:00', '18:00') == []
    _raises('NotFound', s.free_slots, 'attic', '08:00', '18:00')
`

const b02 = (fn: string, name: string) => ct('_checks_b02', fn, name)

// ── B03 Event ingestion ───────────────────────────────────────────────────────

const B03_STARTER = `"""Webhook ingestion. Requirements arrive one stage at a time: keep every earlier stage passing."""
import hashlib
import hmac
import json


def sign(secret, raw_body):
    """How the sender signs a delivery: hex HMAC-SHA256 of the raw body. Provided; do not change."""
    return hmac.new(secret.encode(), raw_body.encode(), hashlib.sha256).hexdigest()


class Receiver:
    def __init__(self, secret):
        self._secret = secret
        self.events = {}

    def receive(self, raw_body, signature=None):
        """Return (status_code, body_dict). \`signature\` is ignored until stage 2."""
        raise NotImplementedError
`

const B03_SOLUTION = `"""Webhook event ingestion (all four stages)."""
import hashlib
import hmac
import json

REQUIRED = ('id', 'type', 'account_id', 'created_at')
MAX_ATTEMPTS = 3


def sign(secret, raw_body):
    """The sender's signature: hex HMAC-SHA256 of the raw body."""
    return hmac.new(secret.encode(), raw_body.encode(), hashlib.sha256).hexdigest()


class Receiver:
    def __init__(self, secret):
        self._secret = secret
        self.events = {}
        self._order = []

    # Stages 1-3
    def receive(self, raw_body, signature=None):
        expected = sign(self._secret, raw_body)
        if not signature or not hmac.compare_digest(expected, signature):
            return 401, {'error': 'invalid_signature'}
        try:
            payload = json.loads(raw_body)
        except ValueError:
            return 400, {'error': 'invalid_json'}
        if not isinstance(payload, dict):
            return 400, {'error': 'invalid_json'}
        missing = sorted(f for f in REQUIRED if not payload.get(f))
        if missing:
            return 422, {'error': 'missing_fields', 'fields': missing}
        if payload['id'] in self.events:
            return 200, {'status': 'duplicate', 'id': payload['id']}
        self.events[payload['id']] = {'payload': payload, 'state': 'pending', 'attempts': 0}
        self._order.append(payload['id'])
        return 202, {'status': 'accepted', 'id': payload['id']}

    # Stage 3
    def account_status(self, account_id):
        latest = None
        for event_id in self._order:
            p = self.events[event_id]['payload']
            if p['account_id'] != account_id or p['type'] != 'account.status':
                continue
            if latest is None or p['created_at'] > latest['created_at']:
                latest = p
        if latest is None:
            return None
        return (latest.get('data') or {}).get('status')

    # Stage 4
    def process(self, handler):
        pending = [e for e in self._order if self.events[e]['state'] == 'pending']
        pending.sort(key=lambda e: (self.events[e]['payload']['created_at'], e))
        done = 0
        for event_id in pending:
            record = self.events[event_id]
            record['attempts'] += 1
            try:
                handler(record['payload'])
            except Exception:
                if record['attempts'] >= MAX_ATTEMPTS:
                    record['state'] = 'dead'
                continue
            record['state'] = 'done'
            done += 1
        return done

    def replay(self, event_id):
        record = self.events.get(event_id)
        if record is None:
            raise KeyError(event_id)
        if record['state'] != 'dead':
            return False
        record['state'] = 'pending'
        record['attempts'] = 0
        return True
`

const B03_CHECKS = `import json
import ingest.receiver as m

SECRET = 'whsec_test_synthetic_123'


def _body(**fields):
    base = {'id': 'evt_1', 'type': 'account.status', 'account_id': 'acc_1', 'created_at': '2026-12-03T09:00:00Z', 'data': {'status': 'active'}}
    base.update(fields)
    return json.dumps(base)


def _sig(raw):
    return m.sign(SECRET, raw)


def _send(r, raw):
    return r.receive(raw, _sig(raw))


# Stage 1 receivers take one argument; from stage 2 on, a signature too.
    try:
        return r.receive(raw, _sig(raw))
    except TypeError:
        return r.receive(raw)


# Stage 1
def test_valid_event_is_accepted():
    r = m.Receiver(SECRET)
    status, body = _send(r, _body())
    assert status == 202, 'expected 202, got ' + repr(status)
    assert body == {'status': 'accepted', 'id': 'evt_1'}, 'got ' + repr(body)
    assert r.events['evt_1']['payload']['account_id'] == 'acc_1'
    assert r.events['evt_1']['state'] == 'pending'


def test_bad_json_is_400():
    r = m.Receiver(SECRET)
    for raw in ('{not json', '', '[1, 2]'):
        status, body = _send(r, raw)
        assert (status, body) == (400, {'error': 'invalid_json'}), repr(raw) + ' gave ' + repr((status, body))
    assert r.events == {}


def test_missing_fields_are_listed():
    r = m.Receiver(SECRET)
    status, body = _send(r, json.dumps({'id': 'evt_2', 'type': 'account.status'}))
    assert status == 422, 'expected 422, got ' + repr(status)
    assert body == {'error': 'missing_fields', 'fields': ['account_id', 'created_at']}, 'got ' + repr(body)


def test_empty_values_count_as_missing():
    r = m.Receiver(SECRET)
    status, body = _send(r, _body(account_id='', id='evt_3'))
    assert (status, body) == (422, {'error': 'missing_fields', 'fields': ['account_id']}), repr((status, body))
    assert r.events == {}


# Stage 2
def test_signed_event_is_accepted():
    r = m.Receiver(SECRET)
    raw = _body()
    assert r.receive(raw, _sig(raw))[0] == 202


def test_wrong_or_missing_signature_is_401():
    r = m.Receiver(SECRET)
    raw = _body()
    assert r.receive(raw, m.sign('other_secret', raw)) == (401, {'error': 'invalid_signature'})
    assert r.receive(raw, None) == (401, {'error': 'invalid_signature'})
    assert r.receive(raw, '') == (401, {'error': 'invalid_signature'})
    assert r.events == {}, 'unsigned events must not be stored'


def test_tampered_body_is_401():
    r = m.Receiver(SECRET)
    raw = _body()
    tampered = raw.replace('active', 'closed')
    assert r.receive(tampered, _sig(raw))[0] == 401


def test_signature_checked_before_parsing():
    r = m.Receiver(SECRET)
    assert r.receive('{not json', 'abc')[0] == 401, 'check the signature first: unsigned garbage gets 401, not 400'


# Stage 3
def test_duplicate_delivery():
    r = m.Receiver(SECRET)
    raw = _body()
    assert r.receive(raw, _sig(raw))[0] == 202
    status, body = r.receive(raw, _sig(raw))
    assert (status, body) == (200, {'status': 'duplicate', 'id': 'evt_1'}), repr((status, body))
    assert len(r.events) == 1


def test_latest_status_wins():
    r = m.Receiver(SECRET)
    for raw in (_body(id='e1', created_at='2026-12-03T09:00:00Z', data={'status': 'active'}),
                _body(id='e2', created_at='2026-12-03T10:00:00Z', data={'status': 'paused'})):
        r.receive(raw, _sig(raw))
    assert r.account_status('acc_1') == 'paused'


def test_out_of_order_delivery():
    r = m.Receiver(SECRET)
    for raw in (_body(id='e2', created_at='2026-12-03T10:00:00Z', data={'status': 'paused'}),
                _body(id='e1', created_at='2026-12-03T09:00:00Z', data={'status': 'active'})):
        r.receive(raw, _sig(raw))
    assert r.account_status('acc_1') == 'paused', 'a late, older event must not overwrite a newer status'


def test_status_is_per_account_and_type():
    r = m.Receiver(SECRET)
    for raw in (_body(id='e1', data={'status': 'active'}),
                _body(id='e2', account_id='acc_2', created_at='2026-12-03T11:00:00Z', data={'status': 'closed'}),
                _body(id='e3', type='invoice.paid', created_at='2026-12-03T12:00:00Z', data={'amount': 40})):
        r.receive(raw, _sig(raw))
    assert r.account_status('acc_1') == 'active'
    assert r.account_status('acc_2') == 'closed'
    assert r.account_status('acc_9') is None


# Stage 4
def _load(r, *events):
    for ev in events:
        raw = _body(**ev)
        r.receive(raw, _sig(raw))


def test_process_in_created_order():
    r = m.Receiver(SECRET)
    _load(r, {'id': 'b', 'created_at': '2026-12-03T10:00:00Z'}, {'id': 'a', 'created_at': '2026-12-03T09:00:00Z'})
    seen = []
    assert r.process(lambda p: seen.append(p['id'])) == 2
    assert seen == ['a', 'b'], 'process oldest first; got ' + repr(seen)
    assert r.events['a']['state'] == 'done'


def test_done_events_are_not_redelivered():
    r = m.Receiver(SECRET)
    _load(r, {'id': 'a'})
    seen = []
    r.process(lambda p: seen.append(p['id']))
    assert r.process(lambda p: seen.append(p['id'])) == 0
    assert seen == ['a']


def test_failures_retry_then_dead_letter():
    r = m.Receiver(SECRET)
    _load(r, {'id': 'a', 'created_at': '2026-12-03T09:00:00Z'}, {'id': 'b', 'created_at': '2026-12-03T10:00:00Z'})
    calls = []

    def flaky(p):
        calls.append(p['id'])
        if p['id'] == 'a':
            raise RuntimeError('downstream timeout')

    assert r.process(flaky) == 1, 'one bad event must not stop the others'
    assert r.events['a']['state'] == 'pending' and r.events['a']['attempts'] == 1
    r.process(flaky)
    r.process(flaky)
    assert r.events['a']['state'] == 'dead', 'after 3 failed attempts the event is dead'
    assert r.events['a']['attempts'] == 3
    r.process(flaky)
    assert calls.count('a') == 3, 'dead events are not retried automatically'
    assert calls.count('b') == 1


def test_replay_dead_event():
    r = m.Receiver(SECRET)
    _load(r, {'id': 'a'})

    def boom(p):
        raise RuntimeError('down')

    for _ in range(3):
        r.process(boom)
    assert r.replay('a') is True
    assert r.events['a']['state'] == 'pending' and r.events['a']['attempts'] == 0
    assert r.process(lambda p: None) == 1
    assert r.replay('a') is False, 'only dead events can be replayed'
`

const b03 = (fn: string, name: string) => ct('_checks_b03', fn, name)

// ── B04 Inventory ─────────────────────────────────────────────────────────────

const B04_STARTER = `"""Inventory. Requirements arrive one stage at a time: keep every earlier stage passing."""


class ValidationError(Exception):
    """Bad input."""


class NotFound(Exception):
    """Unknown SKU or order."""


class Inventory:
    def __init__(self):
        pass

    def add_product(self, sku, name):
        raise NotImplementedError

    def receive(self, sku, qty):
        """Add qty units to the shelf; return the new on-hand count."""
        raise NotImplementedError

    def stock(self, sku):
        raise NotImplementedError
`

const B04_SOLUTION = `"""Inventory with reservations (all four stages)."""


class ValidationError(Exception):
    """Bad input."""


class NotFound(Exception):
    """Unknown SKU or order."""


class OutOfStock(Exception):
    """Not enough available stock for the whole order."""


class Expired(Exception):
    """The reservation ran out before it was shipped."""


HOLD_MINUTES = 30


def _qty(qty):
    if not isinstance(qty, int) or isinstance(qty, bool) or qty < 1:
        raise ValidationError('quantity must be a positive whole number')
    return qty


class Inventory:
    def __init__(self):
        self._names = {}
        self._on_hand = {}
        self._orders = {}
        self._receipts = set()

    # Stage 1
    def add_product(self, sku, name):
        if not isinstance(sku, str) or not sku.strip():
            raise ValidationError('sku is required')
        if sku in self._names:
            raise ValidationError('sku ' + sku + ' already exists')
        self._names[sku] = name
        self._on_hand[sku] = 0

    def receive(self, sku, qty, receipt_id=None):
        if sku not in self._names:
            raise NotFound(sku)
        _qty(qty)
        if receipt_id is not None:
            if receipt_id in self._receipts:
                return self._on_hand[sku]
            self._receipts.add(receipt_id)
        self._on_hand[sku] += qty
        return self._on_hand[sku]

    def stock(self, sku):
        if sku not in self._names:
            raise NotFound(sku)
        return self._on_hand[sku]

    # Stage 2 (+ stage 3 expiry via \`now\`)
    def _live(self, order, now):
        return order['state'] == 'reserved' and now < order['at'] + HOLD_MINUTES

    def available(self, sku, now=0):
        if sku not in self._names:
            raise NotFound(sku)
        held = sum(o['items'].get(sku, 0) for o in self._orders.values() if self._live(o, now))
        return self._on_hand[sku] - held

    def reserve(self, order_id, items, now=0):
        if order_id in self._orders and self._orders[order_id]['state'] == 'reserved' and self._live(self._orders[order_id], now):
            raise ValidationError('order ' + order_id + ' already has a reservation')
        if not items:
            raise ValidationError('an order needs at least one item')
        for sku, qty in items.items():
            if sku not in self._names:
                raise NotFound(sku)
            _qty(qty)
        short = sorted(sku for sku, qty in items.items() if self.available(sku, now) < qty)
        if short:
            raise OutOfStock(', '.join(short))
        self._orders[order_id] = {'items': dict(items), 'state': 'reserved', 'at': now}

    def _order(self, order_id):
        if order_id not in self._orders:
            raise NotFound(order_id)
        return self._orders[order_id]

    def ship(self, order_id, now=0):
        order = self._order(order_id)
        if order['state'] != 'reserved':
            raise ValidationError('order ' + order_id + ' is ' + order['state'])
        if not self._live(order, now):
            order['state'] = 'expired'
            raise Expired(order_id)
        for sku, qty in order['items'].items():
            self._on_hand[sku] -= qty
        order['state'] = 'shipped'

    def cancel(self, order_id):
        order = self._order(order_id)
        if order['state'] == 'shipped':
            raise ValidationError('order ' + order_id + ' already shipped')
        order['state'] = 'cancelled'

    # Stage 4
    def low_stock(self, threshold, now=0):
        return sorted(sku for sku in self._names if self.available(sku, now) < threshold)
`

const B04_CHECKS = `import stock.inventory as m


def _raises(exc_name, fn, *args, **kw):
    exc = getattr(m, exc_name, None)
    assert exc is not None, 'define ' + exc_name + ' in stock/inventory.py'
    try:
        fn(*args, **kw)
    except exc:
        return
    except Exception as e:
        raise AssertionError('expected ' + exc_name + ', got ' + type(e).__name__ + ': ' + str(e))
    raise AssertionError('expected ' + exc_name + ', but nothing was raised')


def _inv():
    inv = m.Inventory()
    inv.add_product('mug', 'Mug')
    inv.add_product('tee', 'T-shirt')
    return inv


# Stage 1
def test_receive_adds_stock():
    inv = _inv()
    assert inv.stock('mug') == 0
    assert inv.receive('mug', 5) == 5, 'receive returns the new on-hand count'
    assert inv.receive('mug', 3) == 8
    assert inv.stock('mug') == 8 and inv.stock('tee') == 0


def test_product_rules():
    inv = _inv()
    _raises('ValidationError', inv.add_product, 'mug', 'Another mug')
    _raises('ValidationError', inv.add_product, '  ', 'Blank')
    _raises('NotFound', inv.stock, 'hat')
    _raises('NotFound', inv.receive, 'hat', 1)


def test_quantity_validation():
    inv = _inv()
    for bad in (0, -2, 1.5, '3', True):
        _raises('ValidationError', inv.receive, 'mug', bad)
    assert inv.stock('mug') == 0


def test_inventories_are_independent():
    a = _inv()
    a.receive('mug', 4)
    b = m.Inventory()
    _raises('NotFound', b.stock, 'mug')


# Stage 2
def test_reserve_reduces_available_not_stock():
    inv = _inv()
    inv.receive('mug', 5)
    inv.reserve('o1', {'mug': 2})
    assert inv.available('mug') == 3
    assert inv.stock('mug') == 5, 'stock is what is on the shelf; a reservation does not remove it'


def test_reserve_is_all_or_nothing():
    inv = _inv()
    inv.receive('mug', 5)
    inv.receive('tee', 1)
    _raises('OutOfStock', inv.reserve, 'o1', {'mug': 2, 'tee': 2})
    assert inv.available('mug') == 5 and inv.available('tee') == 1, 'a failed order must hold nothing'
    _raises('NotFound', inv.reserve, 'o2', {'hat': 1})
    _raises('ValidationError', inv.reserve, 'o3', {'mug': 0})
    _raises('ValidationError', inv.reserve, 'o4', {})


def test_ship_and_cancel():
    inv = _inv()
    inv.receive('mug', 5)
    inv.reserve('o1', {'mug': 2})
    inv.reserve('o2', {'mug': 3})
    _raises('OutOfStock', inv.reserve, 'o3', {'mug': 1})
    inv.ship('o1')
    assert (inv.stock('mug'), inv.available('mug')) == (3, 0)
    inv.cancel('o2')
    assert (inv.stock('mug'), inv.available('mug')) == (3, 3)
    _raises('ValidationError', inv.ship, 'o1')
    _raises('ValidationError', inv.cancel, 'o1')
    _raises('NotFound', inv.ship, 'o9')


def test_cannot_double_reserve_same_order():
    inv = _inv()
    inv.receive('mug', 5)
    inv.reserve('o1', {'mug': 1})
    _raises('ValidationError', inv.reserve, 'o1', {'mug': 1})
    assert inv.available('mug') == 4


# Stage 3
def test_reservation_expires_after_30_minutes():
    inv = _inv()
    inv.receive('mug', 5)
    inv.reserve('o1', {'mug': 4}, now=100)
    assert inv.available('mug', now=129) == 1
    assert inv.available('mug', now=130) == 5, 'at 30 minutes the hold has expired'


def test_expired_stock_can_be_reserved_again():
    inv = _inv()
    inv.receive('mug', 5)
    inv.reserve('o1', {'mug': 4}, now=0)
    _raises('OutOfStock', inv.reserve, 'o2', {'mug': 4}, now=10)
    inv.reserve('o2', {'mug': 4}, now=40)
    assert inv.available('mug', now=40) == 1


def test_shipping_expired_reservation_fails():
    inv = _inv()
    inv.receive('mug', 5)
    inv.reserve('o1', {'mug': 2}, now=0)
    _raises('Expired', inv.ship, 'o1', now=45)
    assert inv.stock('mug') == 5, 'nothing leaves the shelf for an expired order'
    inv.reserve('o2', {'mug': 2}, now=50)
    inv.ship('o2', now=79)
    assert inv.stock('mug') == 3


def test_old_calls_still_work():
    inv = _inv()
    inv.receive('tee', 2)
    inv.reserve('o1', {'tee': 2})
    inv.ship('o1')
    assert inv.stock('tee') == 0, 'calls without now (default 0) keep their stage 2 behavior'


# Stage 4
def test_receipt_ids_are_idempotent():
    inv = _inv()
    assert inv.receive('mug', 10, receipt_id='r-1') == 10
    assert inv.receive('mug', 10, receipt_id='r-1') == 10, 'the same receipt counted twice is a phantom delivery'
    assert inv.receive('mug', 10, receipt_id='r-2') == 20
    assert inv.receive('mug', 1) == 21, 'receipts without an id are always counted'


def test_failed_receipt_can_be_retried():
    inv = _inv()
    _raises('ValidationError', inv.receive, 'mug', 0, receipt_id='r-9')
    assert inv.receive('mug', 3, receipt_id='r-9') == 3, 'a rejected receipt must not burn its id'


def test_low_stock():
    inv = _inv()
    inv.add_product('cap', 'Cap')
    inv.receive('mug', 10)
    inv.receive('tee', 3)
    inv.reserve('o1', {'mug': 8}, now=0)
    assert inv.low_stock(5) == ['cap', 'mug', 'tee'], 'low stock uses available, sorted by sku'
    assert inv.low_stock(5, now=30) == ['cap', 'tee'], 'expired holds no longer count'
    assert inv.low_stock(0) == []
`

const b04 = (fn: string, name: string) => ct('_checks_b04', fn, name)

const ASSESSMENT_RULES = md(
  'Synthetic practice assessment. Format: one module, four levels, about 60 minutes.',
  '',
  '- Only the current level’s requirements are visible. The next level appears when every check so far passes.',
  '- Checks are cumulative: a later level may not break an earlier one.',
  '- Later levels may change an earlier rule. Change the code, not the old checks.',
  '- Python standard library only. Read the whole level before you type.'
)

export const CASES_BUILD: AppliedCase[] = [
  {
    id: 'b01-parcel-service',
    code: 'B01',
    unitIds: ['p10'],
    title: 'Parcel service in four levels',
    kind: 'build',
    difficulty: 3,
    minutes: 60,
    customerReport: md(
      'Practical assessment brief (synthetic).',
      '',
      'You are joining the team behind a small parcel-tracking API. Build the core `ParcelService` in `parcels/service.py`. You will get the requirements one level at a time: create and look up parcels, then status rules, then tracking events from an external carrier, then the messy reality of those events (retries and late deliveries).',
      '',
      'Talk through your plan before each level: what state you keep, what you validate, and what each method returns or raises.'
    ),
    expectedBehavior:
      'Every level’s checks pass at the end, with earlier levels still green. Bad input raises a named exception before any state changes; carrier events are applied at most once and never move a parcel backwards in time.',
    docs: md(
      '## Parcel service (internal, synthetic)',
      '',
      '- A parcel is a dict: `id`, `sender`, `recipient`, `weight_kg`, `status`, plus fields later levels add.',
      '- Ids are `P1`, `P2`, … per service instance.',
      '- Exceptions are the service’s contract with the route layer: `ValidationError` becomes 422, `NotFound` 404, and (level 2) `InvalidTransition` 409.',
      '- Carrier events (level 3) look like `{"event_id": "e-1", "tracking_id": "P1", "status": "PICKED_UP", "occurred_at": "2026-12-03T09:15:00+01:00"}`.'
    ),
    evidence: [
      { id: 'brief', label: 'Assessment rules', kind: 'doc', text: ASSESSMENT_RULES },
      {
        id: 'carrier-doc',
        label: 'Carrier webhook notes (excerpt)',
        kind: 'doc',
        text: md(
          'Carrier status codes: PICKED_UP, IN_TRANSIT, OUT_FOR_DELIVERY, DELIVERED. Other codes (for example LABEL_PRINTED) are informational.',
          '',
          'Delivery is at least once: if we do not answer in time, the same event (same `event_id`) is sent again. Events are not guaranteed to arrive in the order they happened. `occurred_at` is ISO 8601 with the depot’s UTC offset.'
        )
      },
      {
        id: 'sample-events',
        label: 'Sample delivery log (synthetic)',
        kind: 'log',
        text: md(
          '09:16:02Z  deliver e-101 P1 PICKED_UP         occurred_at=2026-12-03T10:15:00+01:00   -> timeout, will retry',
          '09:16:32Z  deliver e-101 P1 PICKED_UP         occurred_at=2026-12-03T10:15:00+01:00   -> 200',
          '11:02:10Z  deliver e-103 P1 OUT_FOR_DELIVERY  occurred_at=2026-12-03T11:00:00+00:00   -> 200',
          '11:02:12Z  deliver e-102 P1 IN_TRANSIT        occurred_at=2026-12-03T11:30:00+01:00   -> 200'
        )
      }
    ],
    files: [
      { path: 'parcels/service.py', text: B01_STARTER, editable: true },
      { path: '_checks_b01.py', text: B01_CHECKS, editable: false, hidden: true }
    ],
    deliverables: [
      'parcels/service.py passing every level',
      'Before each level: two sentences on the state you keep and what you validate',
      'At the end: what you would test next and one trade-off you made'
    ],
    hints: [
      'Keep all state on `self` (a dict of parcels by id and a counter). A class-level dict is shared by every instance.',
      'Validate everything first, then change state. A rejected call must not use up an id or touch a parcel.',
      'Level 2: write the allowed transitions as a dict of sets. Then the rule is one lookup, and changing it later is one line.',
      'Level 3: `datetime.fromisoformat` reads the offset; `.astimezone(timezone.utc)` converts. A timestamp without an offset has `tzinfo is None`.',
      'Level 4: remember every `event_id` you have processed (a set). Compare times as datetimes, never as strings.'
    ],
    checks: [],
    stages: [
      {
        title: 'Level 1: create and retrieve',
        requirement: md(
          'Implement `create(sender, recipient, weight_kg)` and `get(parcel_id)`.',
          '',
          '- `create` returns the new parcel as a dict with `id`, `sender`, `recipient`, `weight_kg` and `status` (`"created"`). Ids are `P1`, `P2`, … in creation order, per service.',
          '- `sender` and `recipient` must be non-blank strings; store them trimmed.',
          '- `weight_kg` must be a number (int or float, not a string or bool) above 0 and at most 30.',
          '- Any invalid input raises `ValidationError`, and the rejected call does not use up an id.',
          '- `get` returns the stored parcel; an unknown id raises `NotFound`.'
        ),
        checks: [
          b01('test_create_returns_parcel', 'create returns P1 with status created'),
          b01('test_get_returns_stored_parcel', 'get returns the stored, trimmed parcel'),
          b01('test_create_validation', 'invalid weight or blank names raise ValidationError'),
          b01('test_get_unknown_raises_not_found', 'unknown id raises NotFound'),
          b01('test_services_do_not_share_state', 'two services do not share parcels or ids')
        ]
      },
      {
        title: 'Level 2: status transitions',
        requirement: md(
          'Add `update_status(parcel_id, new_status)`, returning the updated parcel.',
          '',
          'Allowed moves:',
          '',
          '| from | to |',
          '|---|---|',
          '| created | picked_up, cancelled |',
          '| picked_up | in_transit |',
          '| in_transit | out_for_delivery |',
          '| out_for_delivery | delivered, in_transit (failed delivery attempt) |',
          '| delivered, cancelled | nothing (final) |',
          '',
          '- Any other move raises a new exception, `InvalidTransition`, and leaves the parcel unchanged.',
          '- A status that is not one of the six above raises `ValidationError`; an unknown parcel raises `NotFound`.',
          '- Every parcel now has `history`: the list of statuses it has had, starting with `["created"]`.'
        ),
        checks: [
          b01('test_happy_path_and_history', 'created → delivered, with history'),
          b01('test_skipping_a_step_is_rejected', 'skipping a step raises InvalidTransition and changes nothing'),
          b01('test_final_states_and_cancel_rule', 'final states are final; cancel only before pickup'),
          b01('test_failed_attempt_and_bad_input', 'failed attempt goes back to in_transit; unknown status/parcel')
        ]
      },
      {
        title: 'Level 3: carrier tracking events',
        requirement: md(
          'Add `process_event(event)`. An event is a dict with `event_id`, `tracking_id` (our parcel id), `status` (a carrier code) and `occurred_at` (ISO 8601 with a UTC offset).',
          '',
          '- Map carrier codes: `PICKED_UP` → picked_up, `IN_TRANSIT` → in_transit, `OUT_FOR_DELIVERY` → out_for_delivery, `DELIVERED` → delivered.',
          '- Return `"applied"` when the parcel moved, `"ignored"` for any other carrier code, and `"rejected"` when the move is not allowed by level 2 (the parcel is unchanged; do not raise: the carrier cannot fix it).',
          '- A missing or empty field, or an `occurred_at` that is not ISO 8601 or has no offset, raises `ValidationError`. An unknown `tracking_id` raises `NotFound`.',
          '- Parcels get `last_event_at`: `None` at first, then the UTC ISO string of the last applied event (for example `"2026-12-03T08:15:00+00:00"` for `09:15:00+01:00`).'
        ),
        checks: [
          b01('test_event_applied', 'PICKED_UP is applied'),
          b01('test_last_event_at_is_utc', 'last_event_at is stored in UTC'),
          b01('test_unmapped_and_invalid_events', 'unknown codes ignored, invalid moves rejected, nothing changes'),
          b01('test_event_validation', 'missing fields, naive or garbage timestamps, unknown parcel')
        ]
      },
      {
        title: 'Level 4: duplicates and late events',
        requirement: md(
          'The carrier retries deliveries and does not keep them in order (see the delivery log).',
          '',
          '- An `event_id` that was already processed, whatever its result, returns `"duplicate"` and changes nothing.',
          '- An event that happened before the parcel’s `last_event_at` returns `"stale"` and changes nothing. Compare moments in time: `10:30+01:00` is earlier than `10:00+00:00`.',
          '- Replaying a whole batch of events a second time must change nothing.',
          '- Validation and `NotFound` from level 3 still come first.'
        ),
        checks: [
          b01('test_duplicate_event', 'a redelivered event returns duplicate'),
          b01('test_late_event_is_stale', 'an older event returns stale'),
          b01('test_stale_compares_instants_not_strings', 'times are compared as instants, not strings'),
          b01('test_replaying_a_batch_is_safe', 'replaying the whole batch changes nothing')
        ]
      }
    ],
    diagnosis: {
      question: 'Level 4: the carrier redelivers events and sends some late. Which design handles both safely?',
      options: [
        'Remember processed event_ids and skip repeats; skip events older than the parcel’s last applied event, comparing UTC datetimes.',
        'Skip an event when the parcel already has that status; compare occurred_at strings to detect late events.',
        'Sort each incoming event into the history by occurred_at and recompute the status from scratch every time.',
        'Return an error for duplicates so the carrier stops retrying.'
      ],
      answer: 0
    },
    keyEvidence: ['carrier-doc', 'sample-events'],
    decisions: ['fix'],
    lookFors: {
      diagnosis: [
        'Names at-least-once delivery and out-of-order arrival as the two separate problems in level 4.',
        'Explains why “same status already” is not a duplicate check (out_for_delivery → in_transit → out_for_delivery is legal).'
      ],
      evidence: [
        'Points at e-101 delivered twice and e-102 arriving after e-103 in the delivery log.',
        'Notices e-102’s 11:30+01:00 is 10:30 UTC, earlier than e-103’s 11:00 UTC.'
      ],
      resolution: [
        'Validates before mutating; rejected calls leave no trace (no burned id, no history entry).',
        'Transitions in one table; carrier codes in one map; exceptions match the route layer’s status codes.',
        'Dedup by event_id and a stale check on UTC datetimes.'
      ],
      verification: [
        'Runs the checks after every level and keeps earlier levels green.',
        'Adds an edge case of their own (equal timestamps, a duplicate of a rejected event).'
      ],
      communication: [
        'States the plan before coding each level, and the trade-off of dropping stale events (history misses a step) versus reordering.',
        'Closes with what they would test or log next (rejected and stale counts per carrier).'
      ],
      time: ['Level 1 within 10 minutes; leaves time for level 4, the one that separates candidates.']
    },
    solution: {
      summary:
        'Keep parcels and a counter on the instance; validate first, then mutate. Transitions live in one dict of sets; carrier codes in one map. Events: validate fields and parse occurred_at to an aware UTC datetime, check the parcel exists, skip seen event_ids (duplicate), ignore unmapped codes, skip events older than last_event_at (stale), then apply through update_status and turn InvalidTransition into "rejected".',
      files: { 'parcels/service.py': B01_SOLUTION }
    },
    repair: { lessonIds: ['ap-p10-timed-build', 'ap-p07-retries-idempotency', 'ap-p03-validation-errors'], repIds: ['ap-p07-idempotent-apply', 'ap-p07-utc-compare'] },
    tags: ['progressive build', 'timed', 'parcel app']
  },
  {
    id: 'b02-room-booking',
    code: 'B02',
    unitIds: ['p10'],
    title: 'Room booking with a rule change',
    kind: 'build',
    difficulty: 3,
    minutes: 60,
    customerReport: md(
      'Practical assessment brief (synthetic).',
      '',
      'An office-management product needs meeting-room bookings. Build `BookingSystem` in `booking/rooms.py`: rooms and bookings first, then conflicts and cancellation, then a business rule that changes mid-assessment, then a free-time view for the calendar screen.'
    ),
    expectedBehavior:
      'Bookings never overlap (with the cleaning buffer for large rooms), only the owner can cancel, invalid input is rejected before any state changes, and free_slots matches what book would accept.',
    evidence: [
      { id: 'brief', label: 'Assessment rules', kind: 'doc', text: ASSESSMENT_RULES },
      {
        id: 'product-note',
        label: 'Product note from the facilities team',
        kind: 'note',
        text: 'Times are local office time, "HH:MM", all on the same day. Rooms are small (huddle rooms) or large (the hall, the training room). Cleaning between meetings is a known complaint for large rooms; expect that to come up.'
      }
    ],
    files: [
      { path: 'booking/rooms.py', text: B02_STARTER, editable: true },
      { path: '_checks_b02.py', text: B02_CHECKS, editable: false, hidden: true }
    ],
    deliverables: ['booking/rooms.py passing every level', 'One sentence per level on what changed in your design', 'The edge case you were least sure about'],
    hints: [
      'Convert "HH:MM" to minutes since midnight once, at the edge; compare integers everywhere else.',
      'Two intervals [s1, e1) and [s2, e2) overlap when s1 < e2 and s2 < e1. Back-to-back is not an overlap.',
      'Level 3: widen each existing booking by the buffer on both sides, then reuse the same overlap test.',
      'Level 4: sort the (widened) busy intervals, walk from opening time, and emit the gaps. Clip to opening and closing time.'
    ],
    checks: [],
    stages: [
      {
        title: 'Level 1: rooms and bookings',
        requirement: md(
          '- `add_room(room_id, capacity)`: capacity is a whole number of at least 1; a room id that already exists raises `ValidationError`.',
          '- `book(room_id, user, start, end, people)` returns the booking dict: `id` (`B1`, `B2`, …), `room_id`, `user`, `start`, `end`, `people`, `status` (`"confirmed"`).',
          '- `start` and `end` are `"HH:MM"` (two digits each, 00:00–23:59). Malformed times, `start` not before `end`, `people` below 1 or above the room’s capacity raise `ValidationError`. A rejected booking does not use up an id.',
          '- An unknown room raises `NotFound`; `get(booking_id)` returns the booking or raises `NotFound`.'
        ),
        checks: [
          b02('test_book_and_get', 'book returns B1 and get returns it'),
          b02('test_room_rules', 'duplicate room, zero capacity, unknown room, too many people'),
          b02('test_time_validation', 'malformed or reversed times are rejected'),
          b02('test_get_unknown_and_isolation', 'unknown booking; systems do not share rooms')
        ]
      },
      {
        title: 'Level 2: conflicts and cancellation',
        requirement: md(
          '- A booking that overlaps a confirmed booking in the same room raises a new `Conflict`. A booking may start exactly when another ends.',
          '- `cancel(booking_id, user)` sets status to `"cancelled"` and returns the booking. Only the user who booked may cancel: anyone else raises a new `Forbidden`. Unknown id: `NotFound`.',
          '- Cancelled bookings no longer block the room.'
        ),
        checks: [
          b02('test_overlap_is_a_conflict', 'overlapping bookings raise Conflict'),
          b02('test_back_to_back_and_other_rooms_are_fine', 'back-to-back and other rooms are allowed'),
          b02('test_cancel_frees_the_slot', 'cancelling frees the slot'),
          b02('test_only_the_owner_can_cancel', 'only the owner can cancel')
        ]
      },
      {
        title: 'Level 3: rule change, cleaning buffer',
        requirement: md(
          'Facilities changed the rule. Rooms with capacity **10 or more** need a 15-minute cleaning gap: in those rooms a booking must end at least 15 minutes before the next one starts, and start at least 15 minutes after the previous one ends. Otherwise it raises `Conflict`.',
          '',
          'Rooms under 10 seats keep the level 2 rule (back-to-back is fine).'
        ),
        checks: [
          b02('test_large_room_needs_buffer_after', 'large room: 15 minutes after a booking'),
          b02('test_large_room_needs_buffer_before', 'large room: 15 minutes before a booking'),
          b02('test_small_rooms_unchanged', 'small rooms unchanged'),
          b02('test_capacity_ten_is_large', 'capacity 10 counts as large, 9 does not')
        ]
      },
      {
        title: 'Level 4: free slots for the calendar',
        requirement: md(
          'Add `free_slots(room_id, open_at, close_at)`: the list of `("HH:MM", "HH:MM")` windows between `open_at` and `close_at` in which a new booking would be accepted, in time order.',
          '',
          '- Confirmed bookings (widened by the buffer in large rooms) are busy; cancelled ones are not.',
          '- Bookings that cross opening or closing time are clipped. No zero-length windows.',
          '- Unknown room: `NotFound`.'
        ),
        checks: [
          b02('test_free_slots_empty_room', 'an empty room is free all day'),
          b02('test_free_slots_small_room', 'gaps between bookings, back-to-back merged'),
          b02('test_free_slots_with_buffer_and_cancel', 'buffer applies; cancelled bookings are free'),
          b02('test_free_slots_edges', 'clipping, a fully booked day, unknown room')
        ]
      }
    ],
    diagnosis: {
      question: 'Level 3 changes the overlap rule for large rooms. Which change keeps levels 1–4 consistent?',
      options: [
        'Compute a gap per room (15 or 0) and use it inside the one overlap test that both book and free_slots rely on.',
        'Add 15 minutes to the end time stored on every new booking in a large room.',
        'Write a second overlap function for large rooms and call it from book only.',
        'Reject any large-room booking within an hour of another booking.'
      ],
      answer: 0
    },
    keyEvidence: ['product-note'],
    decisions: ['fix'],
    lookFors: {
      diagnosis: ['Spots that storing a padded end time would corrupt what get returns and double-pad later checks.', 'Treats the buffer as a rule about the room, not about the booking.'],
      evidence: ['Uses the product note’s hint that large rooms are the cleaning problem.', 'Reads the boundary cases: exactly 15 minutes is allowed; capacity 10 is large.'],
      resolution: ['One overlap test with a per-room gap, reused by free_slots.', 'Times parsed once into minutes; validation before any state change.'],
      verification: ['Keeps level 1–2 checks green after the rule change.', 'Tests boundaries: back-to-back, 14 vs 15 minutes, clipping at opening time.'],
      communication: ['Says out loud that a rule changed and which earlier behavior it affects.', 'Asks a sensible clarifying question (local time zone, multi-day bookings) and states the assumption.'],
      time: ['Leaves at least 15 minutes for free_slots.']
    },
    solution: {
      summary:
        'Parse "HH:MM" to minutes at the edge. Store bookings with their minute values; a per-room gap (15 for capacity ≥ 10, else 0) widens existing bookings in the single overlap test s < e2 + gap and s2 < e + gap. Cancel checks ownership. free_slots sorts widened busy intervals and emits clipped gaps.',
      files: { 'booking/rooms.py': B02_SOLUTION }
    },
    repair: { lessonIds: ['ap-p10-timed-build', 'ap-p03-validation-errors'] },
    tags: ['progressive build', 'timed', 'changing rules']
  },
  {
    id: 'b03-event-ingestion',
    code: 'B03',
    unitIds: ['p10', 'p07'],
    title: 'Webhook ingestion pipeline',
    kind: 'build',
    difficulty: 4,
    minutes: 60,
    customerReport: md(
      'Practical assessment brief (synthetic).',
      '',
      'A SaaS platform receives webhooks from a billing partner. Build the receiving side in `ingest/receiver.py`: accept and validate deliveries, verify signatures, survive duplicates and out-of-order delivery, and hand events to a downstream handler with retries and a dead-letter state.',
      '',
      'Return values mimic HTTP: `(status_code, body_dict)`. The partner retries anything that is not 2xx.'
    ),
    expectedBehavior:
      'Only correctly signed deliveries are stored; malformed ones get 400/422 with a useful body; each event id is stored once; the latest status per account reflects event time, not arrival time; failing events retry up to three times, then wait for a manual replay.',
    evidence: [
      { id: 'brief', label: 'Assessment rules', kind: 'doc', text: ASSESSMENT_RULES },
      {
        id: 'partner-doc',
        label: 'Partner webhook documentation (synthetic excerpt)',
        kind: 'doc',
        text: md(
          'Each delivery is a JSON object: `id`, `type`, `account_id`, `created_at` (UTC, `YYYY-MM-DDTHH:MM:SSZ`), and `data`.',
          'We sign the raw request body with your endpoint secret (HMAC-SHA256, hex) and send it as the signature header.',
          'Deliveries are at least once and may arrive out of order. Answer 2xx quickly; do slow work after acknowledging.'
        )
      },
      {
        id: 'incident-note',
        label: 'Note from the previous on-call',
        kind: 'note',
        text: 'Last month a partner outage made our handler fail for an hour. The old receiver retried forever in a loop and blocked every other event. Nobody could tell which events had been lost.'
      }
    ],
    files: [
      { path: 'ingest/receiver.py', text: B03_STARTER, editable: true },
      { path: '_checks_b03.py', text: B03_CHECKS, editable: false, hidden: true }
    ],
    secrets: ['whsec_test_synthetic_123'],
    deliverables: ['ingest/receiver.py passing every level', 'Why the signature check comes before JSON parsing', 'How an operator finds and replays dead events'],
    hints: [
      'Level 1: json.loads raises ValueError on bad JSON; also reject a body that parses but is not a dict.',
      'Level 2: compute sign(secret, raw_body) and compare with hmac.compare_digest. Check before parsing anything.',
      'Level 3: store events by id; for the latest status, pick the account.status event with the greatest created_at (the Z format sorts as text).',
      'Level 4: keep state and attempts per event. Catch the handler’s exception per event so one failure does not stop the loop.'
    ],
    checks: [],
    stages: [
      {
        title: 'Level 1: accept and validate',
        requirement: md(
          '`receive(raw_body, signature=None)` returns `(status, body)`:',
          '',
          '- Not JSON, or JSON that is not an object: `(400, {"error": "invalid_json"})`.',
          '- Missing or empty `id`, `type`, `account_id` or `created_at`: `(422, {"error": "missing_fields", "fields": [...]})` with the missing names sorted.',
          '- Otherwise store it as `self.events[id] = {"payload": <the dict>, "state": "pending", "attempts": 0}` and return `(202, {"status": "accepted", "id": id})`.'
        ),
        checks: [
          b03('test_valid_event_is_accepted', 'a valid event gets 202 and is stored as pending'),
          b03('test_bad_json_is_400', 'bad JSON, empty body or a JSON list gets 400'),
          b03('test_missing_fields_are_listed', 'missing fields are listed, sorted, with 422'),
          b03('test_empty_values_count_as_missing', 'empty values count as missing')
        ]
      },
      {
        title: 'Level 2: verify the signature',
        requirement: md(
          'The `signature` argument now matters. It must equal `sign(self._secret, raw_body)`.',
          '',
          '- Missing, empty or wrong: `(401, {"error": "invalid_signature"})` and nothing is stored.',
          '- Check the signature **before** parsing JSON, and compare in constant time (`hmac.compare_digest`).'
        ),
        checks: [
          b03('test_signed_event_is_accepted', 'a correctly signed event is accepted'),
          b03('test_wrong_or_missing_signature_is_401', 'wrong, missing or empty signature gets 401'),
          b03('test_tampered_body_is_401', 'a changed body fails the signature'),
          b03('test_signature_checked_before_parsing', 'signature is checked before JSON parsing')
        ]
      },
      {
        title: 'Level 3: duplicates and order',
        requirement: md(
          '- A delivery whose `id` is already stored returns `(200, {"status": "duplicate", "id": id})` and stores nothing new. (2xx, so the partner stops retrying.)',
          '- Add `account_status(account_id)`: the `data["status"]` of that account’s `account.status` event with the latest `created_at`, whatever order they arrived in. Other event types do not count. No such event: `None`.'
        ),
        checks: [
          b03('test_duplicate_delivery', 'a repeated id gets 200 duplicate and is stored once'),
          b03('test_latest_status_wins', 'the latest status wins'),
          b03('test_out_of_order_delivery', 'a late, older event does not overwrite a newer one'),
          b03('test_status_is_per_account_and_type', 'per account, only account.status events')
        ]
      },
      {
        title: 'Level 4: processing, retries, dead letters',
        requirement: md(
          'Add `process(handler)` and `replay(event_id)`.',
          '',
          '- `process` calls `handler(payload)` for every pending event, oldest `created_at` first, and returns how many succeeded.',
          '- Success: state `"done"` (never delivered again). Each call adds 1 to `attempts`.',
          '- The handler raising: the event stays `"pending"`, unless that was its 3rd failed attempt, then it becomes `"dead"`. One failure must not stop the other events.',
          '- `replay(event_id)` puts a dead event back to pending with `attempts` 0 and returns `True`; for any other state it returns `False`.'
        ),
        checks: [
          b03('test_process_in_created_order', 'events are processed oldest first'),
          b03('test_done_events_are_not_redelivered', 'done events are not processed again'),
          b03('test_failures_retry_then_dead_letter', 'failures retry, then dead-letter after 3'),
          b03('test_replay_dead_event', 'a dead event can be replayed')
        ]
      }
    ],
    diagnosis: {
      question: 'Why check the signature before parsing the JSON body?',
      options: [
        'Unauthenticated input should not reach any parsing or validation logic, and the signature covers the raw bytes, not the parsed object.',
        'Parsing JSON is slower than computing an HMAC.',
        'Parsing first would change the body so the signature can never match.',
        'It does not matter; both orders are equally safe.'
      ],
      answer: 0
    },
    keyEvidence: ['partner-doc', 'incident-note'],
    decisions: ['fix'],
    lookFors: {
      diagnosis: ['Separates authenticity (signature), validity (JSON and fields), idempotency (event id) and ordering (created_at).', 'Explains why a duplicate gets 2xx, not 4xx.'],
      evidence: ['Cites the partner doc: at-least-once, out of order, sign the raw body.', 'Uses the incident note to justify a bounded retry and a dead-letter state.'],
      resolution: ['compare_digest on the raw body before json.loads.', 'Per-event try/except; attempts counted; dead after 3; explicit replay.'],
      verification: ['Tests a tampered body and an empty signature, not just a wrong one.', 'Shows one failing event does not block the next.'],
      communication: ['Describes how an operator sees dead events and replays them safely.', 'Never prints or logs the signing secret.'],
      time: ['Gets level 2 done quickly; spends the saved time on level 4.']
    },
    solution: {
      summary:
        'Verify sign(secret, raw_body) with compare_digest first (401), then parse (400), then check required fields (422), then dedupe by id (200 duplicate) and store pending (202). account_status picks the max created_at among account.status events. process sorts pending events by created_at, calls the handler per event inside try/except, counts attempts, marks done or dead after 3; replay resets dead events.',
      files: { 'ingest/receiver.py': B03_SOLUTION }
    },
    repair: { lessonIds: ['ap-p07-auth-webhooks', 'ap-p07-retries-idempotency', 'ap-p10-timed-build'], repIds: ['ap-p07-verify-signature', 'ap-p07-backoff'] },
    tags: ['progressive build', 'timed', 'webhooks']
  },
  {
    id: 'b04-inventory',
    code: 'B04',
    unitIds: ['p10'],
    title: 'Inventory reservations',
    kind: 'build',
    difficulty: 3,
    minutes: 60,
    customerReport: md(
      'Practical assessment brief (synthetic).',
      '',
      'An e-commerce back office tracks stock for a few hundred SKUs. Build `Inventory` in `stock/inventory.py`: products and receipts first, then order reservations, then a rule that reservations expire, then idempotent receipts and a low-stock report.'
    ),
    expectedBehavior:
      'On-hand stock and available stock are kept distinct; orders reserve all or nothing; expired holds release stock; replayed warehouse receipts are counted once; the low-stock report uses available stock.',
    evidence: [
      { id: 'brief', label: 'Assessment rules', kind: 'doc', text: ASSESSMENT_RULES },
      {
        id: 'ops-note',
        label: 'Warehouse ops note (synthetic)',
        kind: 'note',
        text: 'The warehouse scanner app resends a receipt when the network drops, with the same receipt id. Last quarter that showed 40 mugs we never had and we oversold.'
      }
    ],
    files: [
      { path: 'stock/inventory.py', text: B04_STARTER, editable: true },
      { path: '_checks_b04.py', text: B04_CHECKS, editable: false, hidden: true }
    ],
    deliverables: ['stock/inventory.py passing every level', 'The difference between stock and available, in one sentence', 'How you kept old calls working when `now` arrived'],
    hints: [
      'Keep on-hand counts per SKU and reservations per order; compute available = on hand − live reservations. Do not store available separately.',
      'All or nothing: check every line first, raise if any is short, and only then record the reservation.',
      'Level 3: give `now` a default of 0 so earlier calls keep working; a hold is live while now < reserved_at + 30.',
      'Level 4: remember receipt ids only after the receipt passes validation.'
    ],
    checks: [],
    stages: [
      {
        title: 'Level 1: products and receipts',
        requirement: md(
          '- `add_product(sku, name)`: a blank SKU or one that already exists raises `ValidationError`. New products have 0 in stock.',
          '- `receive(sku, qty)` adds stock and returns the new on-hand count. `qty` must be an int of at least 1 (not a bool, float or string): otherwise `ValidationError`.',
          '- `stock(sku)` returns the on-hand count. Unknown SKUs raise `NotFound` everywhere.'
        ),
        checks: [
          b04('test_receive_adds_stock', 'receive adds stock and returns the count'),
          b04('test_product_rules', 'duplicate or blank SKU; unknown SKU'),
          b04('test_quantity_validation', 'quantities must be positive whole numbers'),
          b04('test_inventories_are_independent', 'two inventories do not share products')
        ]
      },
      {
        title: 'Level 2: reservations',
        requirement: md(
          '- `reserve(order_id, items)` with `items` like `{"mug": 2, "tee": 1}` holds stock for the order. If any line is short of **available** stock, raise a new `OutOfStock` and hold nothing. Empty items or bad quantities: `ValidationError`; unknown SKU: `NotFound`. An order that already holds a reservation cannot reserve again (`ValidationError`).',
          '- `available(sku)` is on hand minus what reservations hold. `stock` is unchanged by reserving.',
          '- `ship(order_id)` removes the reserved units from the shelf; `cancel(order_id)` releases them. Shipping or cancelling an order that is not reserved raises `ValidationError`; an unknown order `NotFound`.'
        ),
        checks: [
          b04('test_reserve_reduces_available_not_stock', 'reserving reduces available, not stock'),
          b04('test_reserve_is_all_or_nothing', 'a short order holds nothing'),
          b04('test_ship_and_cancel', 'ship removes stock; cancel releases it'),
          b04('test_cannot_double_reserve_same_order', 'one reservation per order')
        ]
      },
      {
        title: 'Level 3: rule change, holds expire',
        requirement: md(
          'Carts were holding stock forever. Reservations now last 30 minutes.',
          '',
          '- `reserve`, `available` and `ship` take an optional `now` (minutes, default 0). A hold made at `t` counts while `now < t + 30`.',
          '- Expired holds no longer reduce available stock and may be re-reserved by other orders.',
          '- Shipping an expired reservation raises a new `Expired` and removes nothing from the shelf.',
          '- Calls without `now` behave exactly as in level 2.'
        ),
        checks: [
          b04('test_reservation_expires_after_30_minutes', 'a hold expires at 30 minutes'),
          b04('test_expired_stock_can_be_reserved_again', 'expired stock can be reserved again'),
          b04('test_shipping_expired_reservation_fails', 'shipping an expired hold raises Expired'),
          b04('test_old_calls_still_work', 'calls without now still work')
        ]
      },
      {
        title: 'Level 4: idempotent receipts and low stock',
        requirement: md(
          '- `receive(sku, qty, receipt_id=None)`: a receipt id seen before is not counted again (return the current count). Receipts without an id are always counted. A receipt rejected by validation does not use up its id.',
          '- `low_stock(threshold, now=0)`: the SKUs whose **available** stock is below `threshold`, sorted.'
        ),
        checks: [
          b04('test_receipt_ids_are_idempotent', 'a repeated receipt id is counted once'),
          b04('test_failed_receipt_can_be_retried', 'a rejected receipt does not burn its id'),
          b04('test_low_stock', 'low stock uses available and expiry')
        ]
      }
    ],
    diagnosis: {
      question: 'Where should “available” come from?',
      options: [
        'Compute it from on-hand stock minus live reservations each time it is asked for.',
        'Keep an available counter per SKU and decrement it on reserve, increment on cancel.',
        'Subtract reserved units from on-hand stock when reserving.',
        'Store it on each order.'
      ],
      answer: 0
    },
    keyEvidence: ['ops-note'],
    decisions: ['fix'],
    lookFors: {
      diagnosis: ['Sees that a stored available counter cannot expire holds without a sweep, and drifts when a release is missed.', 'Separates physical stock from promised stock.'],
      evidence: ['Uses the ops note to motivate receipt ids before level 4 asks for them.'],
      resolution: ['All-or-nothing check before mutation.', 'now defaults to 0 so earlier levels keep passing.', 'Receipt ids recorded only after validation.'],
      verification: ['Checks the 29/30-minute boundary.', 'Re-runs level 2 checks after adding expiry.'],
      communication: ['Explains the oversell risk in business terms (orders we cannot fill).', 'States assumptions: minutes as integers, one warehouse.'],
      time: ['Does not over-engineer level 1; leaves time for the rule change.']
    },
    solution: {
      summary:
        'On hand per SKU; reservations per order with items, state and reserved-at minute. available = on hand − items of live reservations (state reserved and now < at + 30). reserve validates every line, raises OutOfStock if any is short, then records. ship checks liveness (Expired), then decrements. Receipt ids go in a set after validation. low_stock filters by available.',
      files: { 'stock/inventory.py': B04_SOLUTION }
    },
    repair: { lessonIds: ['ap-p10-timed-build', 'ap-p07-retries-idempotency'] },
    tags: ['progressive build', 'timed', 'changing rules']
  }
]
