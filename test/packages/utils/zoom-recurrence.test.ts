import { expect, test } from 'vitest'
import { canonicalZoomRecurrence } from '../../../packages/utils/src/zoom-recurrence'
import { zoomMeetingFields, zoomMeetingPersistenceFields } from '../../../packages/utils/src/zoom-meeting-fields'
import { getOverviewMeetingOccurrences } from '../../../apps/console/src/features/overview/overview-meeting-occurrences'
import type { ZoomMeeting } from '@moc/types/streams/zoom'

function meeting(values: Partial<ZoomMeeting> = {}): ZoomMeeting {
    return { id:'meeting',workspaceId:'workspace',zoomMeetingId:101,topic:'Weekly',description:'',meetingType:'recurring_fixed',startTime:'2026-11-20T10:00:00Z',duration:60,timezone:'UTC',joinUrl:null,password:null,recurrenceType:'weekly',recurrenceInterval:1,recurrenceDays:'6',waitingRoom:true,muteOnEntry:true,continuousChat:false,createdBy:'actor',createdAt:'2026-11-01T00:00:00Z',updatedAt:'2026-11-01T00:00:00Z',...values }
}

test('canonical day controls send explicit timezone-aware defaults and reject cross-type day strings', () => {
    expect(canonicalZoomRecurrence('weekly',null,null,'2026-11-20T00:30:00Z','America/New_York')).toMatchObject({recurrenceDays:'5',rule:{weekly_days:'5',end_times:0}})
    expect(canonicalZoomRecurrence('monthly',null,null,'2026-11-20T10:00:00Z','UTC')).toMatchObject({recurrenceDays:'20',rule:{monthly_day:20,end_times:0}})
    expect(canonicalZoomRecurrence('none',7,'2,4','','UTC')).toEqual({recurrenceType:'none',recurrenceInterval:null,recurrenceDays:null,rule:null})
    expect(() => canonicalZoomRecurrence('monthly',1,'2,4','2026-11-20T10:00:00Z','UTC')).toThrow('one monthly day')
    expect(() => canonicalZoomRecurrence('weekly',1,'2,2','2026-11-20T10:00:00Z','UTC')).toThrow('distinct weekdays')
})

test('full details preserve false settings, passcode and full agenda while sparse replies omit unknown fields and host-only data', () => {
    const canonical=zoomMeetingFields({id:101,type:8,agenda:'A'.repeat(750),password:'external-pass',recurrence:{type:2,weekly_days:'6',repeat_interval:2,end_date_time:'2026-11-27T10:00:00Z'},settings:{waiting_room:false,mute_upon_entry:false,continuous_meeting_chat:{enable:true}}})
    expect(canonical).toMatchObject({description:'A'.repeat(750),password:'external-pass',waitingRoom:false,muteOnEntry:false,continuousChat:true,recurrenceType:'weekly',recurrenceInterval:2,recurrenceDays:'6',recurrenceRule:{end_date_time:'2026-11-27T10:00:00Z'}})
    expect(zoomMeetingPersistenceFields(canonical)).toMatchObject({waiting_room:false,mute_on_entry:false,password:'external-pass'})
    expect(zoomMeetingFields({id:101})).toEqual({zoomMeetingId:101})
    expect(zoomMeetingPersistenceFields(zoomMeetingFields({id:101,password:null}))).toEqual({zoom_meeting_id:101,password:null})
    expect(canonical).not.toHaveProperty('start_url')
})

test('Overview stops at finite date/count policies and preserves explicit unlimited recurrence', () => {
    const now=new Date('2026-11-21T00:00:00Z')
    const dates=(value:ZoomMeeting)=>getOverviewMeetingOccurrences(value,now,32).map(item=>item.date.toISOString())
    expect(dates(meeting({recurrenceRule:{type:2,end_date_time:'2026-11-27T10:00:00Z'}}))).toEqual(['2026-11-27T10:00:00.000Z'])
    expect(dates(meeting({recurrenceRule:{type:2,end_times:2}}))).toEqual(['2026-11-27T10:00:00.000Z'])
    expect(dates(meeting({recurrenceRule:{type:2,end_times:0}}))).toHaveLength(4)
    expect(dates(meeting({recurrenceRule:{type:2,end_date_time:'2026-11-20T10:00:00Z'}}))).toEqual([])
})

test('monthly weekday policies and concrete occurrences preserve provider schedule semantics', () => {
    const advanced=zoomMeetingFields({id:101,type:8,recurrence:{type:3,repeat_interval:1,monthly_week:-1,monthly_week_day:6,end_times:0}})
    const series=meeting({...advanced,startTime:'2026-10-30T10:00:00Z'})
    expect(series.recurrenceDays).toBeNull()
    expect(getOverviewMeetingOccurrences(series,new Date('2026-11-01T00:00:00Z'),31).map(value=>value.date.toISOString())).toEqual(['2026-11-27T10:00:00.000Z'])
    const actual=meeting({providerOccurrences:[{occurrenceId:'moved',startTime:'2026-11-22T12:00:00Z',duration:45,status:'available'},{occurrenceId:'cancelled',startTime:'2026-11-27T10:00:00Z',duration:60,status:'deleted'}]})
    expect(getOverviewMeetingOccurrences(actual,new Date('2026-11-21T00:00:00Z'))).toEqual([{date:new Date('2026-11-22T12:00:00Z'),endDate:new Date('2026-11-22T12:45:00Z')}])
    expect(getOverviewMeetingOccurrences(meeting({providerOccurrences:[]}),new Date('2026-11-21T00:00:00Z'))).toEqual([])
})

test('finite daily recurrence retains local clock time across DST and monthly day 31 skips shorter months', () => {
    const daily=meeting({startTime:'2026-10-31T13:00:00Z',timezone:'America/New_York',recurrenceType:'daily',recurrenceDays:null,recurrenceRule:{type:1,end_times:3}})
    expect(getOverviewMeetingOccurrences(daily,new Date('2026-10-31T00:00:00Z'),5).map(value=>value.date.toISOString())).toEqual(['2026-10-31T13:00:00.000Z','2026-11-01T14:00:00.000Z','2026-11-02T14:00:00.000Z'])
    const monthly=meeting({startTime:'2026-01-31T10:00:00Z',recurrenceType:'monthly',recurrenceDays:'31',recurrenceRule:{type:3,monthly_day:31,end_times:2}})
    expect(getOverviewMeetingOccurrences(monthly,new Date('2026-02-01T00:00:00Z'),90).map(value=>value.date.toISOString())).toEqual(['2026-03-31T10:00:00.000Z'])
})


test('explicit unlimited and advanced monthly provider changes replace incompatible saved policy fields', () => {
    const previous=meeting({recurrenceType:'monthly',recurrenceDays:'20',recurrenceRule:{type:3,monthly_day:20,end_date_time:'2026-11-27T10:00:00Z'}})
    const next=zoomMeetingFields({id:101,type:8,recurrence:{type:3,monthly_week:-1,monthly_week_day:6,end_times:0}},previous)
    expect(next.recurrenceDays).toBeNull()
    expect(next.recurrenceRule).toEqual({type:3,monthly_week:-1,monthly_week_day:6,end_times:0})
})
