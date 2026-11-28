import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { expect,it } from 'vitest'
import { createPlayer,emptyClub } from '../domain/model'

it('enforces private membership, administrator writes and atomic revision checks',async()=>{
  const db=new PGlite()
  const admin='00000000-0000-4000-8000-000000000001'
  const member='00000000-0000-4000-8000-000000000002'
  const stranger='00000000-0000-4000-8000-000000000003'
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
      $$;
      grant usage on schema auth to anon, authenticated;
      insert into auth.users values ('${admin}'),('${member}'),('${stranger}');
    `)
    await db.exec(await readFile(new URL('../../supabase/migrations/001_club.sql',import.meta.url),'utf8'))
    await db.query('insert into public.club_members values ($1,\'admin\'),($2,\'member\')',[admin,member])
    const auth=async(id:string)=>{
      await db.exec('reset role; set role authenticated')
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])
    }
    const player={...createPlayer('Đức Anh',0,'p1'),observations:{'General notes':'Shared notes'}}
    const club={...emptyClub,players:[player],sessions:[{id:'s1',date:'2026-07-24',order:1,notes:'Retained',results:{p1:0},resultNotes:{p1:'zero'}}]}
    await db.exec('set role anon')
    await expect(db.query('select public.read_club()')).rejects.toThrow(/permission denied/)
    await auth(stranger)
    expect((await db.query('select public.read_club() as record')).rows).toEqual([{record:null}])
    await auth(admin)
    expect((await db.query('select public.write_club($1,0) as revision',[club])).rows).toEqual([{revision:1}])
    await expect(db.query('select public.write_club($1,0)',[club])).rejects.toThrow(/changed in another window/)
    await expect(db.query('select public.write_club($1,1)',[{...club,sessions:[{...club.sessions[0],results:{unknown:1}}]}])).rejects.toThrow(/foreign key/)
    await auth(member)
    expect((await db.query('select public.read_club() as record')).rows).toEqual([{record:{role:'member',revision:1,club}}])
    await expect(db.query('delete from public.sessions')).rejects.toThrow(/permission denied/)
    await expect(db.query('select public.write_club($1,1)',[emptyClub])).rejects.toThrow(/Administrator access/)
    await auth(admin)
    expect((await db.query('select public.write_club($1,1) as revision',[emptyClub])).rows).toEqual([{revision:2}])
    expect((await db.query('select public.read_club() as record')).rows).toEqual([{record:{role:'admin',revision:2,club:emptyClub}}])
  } finally {await db.close()}
})

