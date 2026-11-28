import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { expect,it } from 'vitest'
import { createPlayer,emptyClub } from '../domain/model'

it('publishes a guest projection and preserves administrator records and revision checks',async()=>{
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
    const runMigration=async(name:string)=>db.exec(await readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8'))
    await runMigration('001_club.sql')
    await db.query("insert into public.club_members values ($1,'admin'),($2,'member')",[admin,member])
    const asRole=async(id?:string)=>{
      await db.exec(id?'reset role; set role authenticated':'reset role; set role anon')
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id??''])
    }
    const player={...createPlayer('Đức Anh',0,'p1'),notes:'Private profile',observations:{'General notes':'Private observation'}}
    const session={id:'s1',date:'2026-07-24',order:1,notes:'Private session',results:{p1:0},resultNotes:{p1:'Private result'},source:{row:4,pot:3}}
    const club={...emptyClub,players:[player],sessions:[session],settings:{...emptyClub.settings,internal:'Private setting',range:{preset:'custom',from:'2026-07-01',internal:'Private range'}}}
    const guestClub={...emptyClub,players:[{...player,notes:'',observations:{}}],sessions:[{id:'s1',date:'2026-07-24',order:1,notes:'',results:{p1:0}}],
      settings:{...emptyClub.settings,range:{preset:'custom',from:'2026-07-01'}}}
    const read=async()=>(await db.query('select public.read_club() as record')).rows[0]
    const write=(value:object,revision:number)=>db.query('select public.write_club($1,$2) as revision',[value,revision])

    // Seed with the original migration to check the upgrade against an existing club.
    await asRole(admin)
    expect((await write(club,0)).rows).toEqual([{revision:1}])
    await db.exec('reset role')
    await runMigration('002_public_read_admin_write.sql')

    const relations=['club_members','players','sessions','session_results','player_observations','application_settings']
    for(const user of [undefined,member,stranger,admin]) {
      await asRole(user)
      expect(await read()).toEqual({record:{role:user===admin?'admin':'guest',revision:user===admin?1:null,club:user===admin?club:guestClub}})
      for(const table of relations) {
        const {rows}=await db.query('select has_table_privilege($1, $2) as granted',['public.'+table,'SELECT, INSERT, UPDATE, DELETE, TRUNCATE'])
        expect(rows).toEqual([{granted:false}])
      }
      await expect(db.query('select * from public.club_members')).rejects.toThrow(/permission denied/)
      if(user!==admin) await expect(write(emptyClub,1)).rejects.toThrow(user?/Administrator access/:/permission denied/)
    }

    await asRole(admin)
    await expect(write(club,0)).rejects.toThrow(/changed in another window/)
    await expect(write({...club,sessions:[{...session,results:{unknown:1}}]},1)).rejects.toThrow(/foreign key/)
    expect(await read()).toMatchObject({record:{role:'admin',revision:1,club}})
    expect((await write({...club,players:[{...player,nickname:'DA'}]},1)).rows).toEqual([{revision:2}])
    await asRole()
    expect(await read()).toMatchObject({record:{role:'guest',revision:null,club:{players:[{nickname:'DA'}],sessions:[{results:{p1:0}}]}}})
    await db.exec('reset role')
    const {rows}=await db.query("select bool_and(relrowsecurity) as enabled from pg_class where oid = any (array['public.club_members'::regclass,'public.players'::regclass,'public.sessions'::regclass,'public.session_results'::regclass,'public.player_observations'::regclass,'public.application_settings'::regclass])")
    expect(rows).toEqual([{enabled:true}])
  } finally {await db.close()}
})
