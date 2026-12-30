"""Draft expected points model. model(k) uses only gameweeks up to k.
model(10, live=True) also applies injuries and bans, and gives Gameweeks 11 to 15.
Reference only: port the logic to TypeScript, do not ship this file."""
import pandas as pd,numpy as np,json,itertools
import os
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'data','')
g=pd.read_csv(D+'merged_gw.csv',on_bad_lines='skip');f=pd.read_csv(D+'fixtures.csv');t=pd.read_csv(D+'teams.csv');p=pd.read_csv(D+'players_raw.csv')
sn=t.set_index('id').short_name;p['tm']=p.team.map(sn);P=p.set_index('id')
ty={1:'GKP',2:'DEF',3:'MID',4:'FWD'};P['pos']=P.element_type.map(ty)
g=g[g.element.isin(P.index)];g['pos']=g.element.map(P.pos)
fx=f.set_index('id');g['tid']=[fx.team_h[a] if h else fx.team_a[a] for a,h in zip(g.fixture,g.was_home.astype(str)=='True')]
GP={'GKP':10,'DEF':6,'MID':5,'FWD':4};CS={'GKP':4,'DEF':4,'MID':1,'FWD':0}
def model(k,live=False,n=5):
  h=g[g.GW<=k];tx=h.groupby(['fixture','tid','opponent_team']).expected_goals.sum().reset_index()
  lg=tx.expected_goals.mean();K=4
  att=((tx.groupby('tid').expected_goals.sum()+K*lg)/(tx.groupby('tid').size()+K)/lg);de=((tx.groupby('opponent_team').expected_goals.sum()+K*lg)/(tx.groupby('opponent_team').size()+K)/lg)
  h=h.assign(dc=np.where(h.pos=='DEF',h.defensive_contribution>=10,np.where(h.pos=='GKP',False,h.defensive_contribution>=12)).astype(float))
  a=h.groupby('element').agg(m=('minutes','sum'),xg=('expected_goals','sum'),xa=('expected_assists','sum'),bo=('bonus','sum'),sv=('saves','sum'),dc=('dc','sum'),yc=('yellow_cards','sum'),v=('value','last'),pos=('pos','first'),tid=('tid','last'))
  r=h[h.GW>k-4].groupby('element').agg(rm=('minutes','sum'),n=('GW','nunique'),s=('starts','sum'));a=a.join(r);a[['rm','s']]=a[['rm','s']].fillna(0);a['n']=min(4,k)
  a['em']=(a.rm/a.n).clip(0,90);a['p60']=(a.s/a.n)*.93
  q=a.groupby('pos')[['m','xg','xa','bo','dc','sv','yc']].sum();av=a[a.m>90*k*.5].groupby('pos').v.mean()
  W=360
  for c in['xg','xa','bo','dc','sv','yc']:
    base=a.pos.map(q[c]/q.m*90)*((a.v/a.pos.map(av))**(1.6 if c in('xg','xa','bo') else 0))
    a[c+'9']=(a[c]*90+base*W)/(a.m+W)
  out={}
  for gw in range(k+1,k+1+n):
    s=pd.Series(0.,index=a.index)
    for _,x in f[f.event==gw].iterrows():
      for me,op,hm in((x.team_h,x.team_a,1.1),(x.team_a,x.team_h,.9)):
        i=a[a.tid==me].index;b=a.loc[i];af=de.get(op,1)*hm;lam=lg*de.get(me,1)*att.get(op,1)*(2-hm)
        mm=b.em/90
        s[i]+=2*b.p60+(b.em>0)*(1-b.p60).clip(0,1)*(mm>.05)*.6+mm*(b.xg9*af*b.pos.map(GP)+b.xa9*af*3+b.bo9+b.dc9*2+b.sv9/3-b.yc9)+b.p60*(b.pos.map(CS)*np.exp(-lam)-b.pos.isin(['GKP','DEF'])*lam*.32)
    if live:
      for i in s.index:
        st=P.status[i];d=gw-k-1
        w=1
        if st=='d':w=(P.chance_of_playing_next_round[i]/100 if d==0 and P.chance_of_playing_next_round[i]==P.chance_of_playing_next_round[i] else 1)
        if st=='s':w=0 if d<3 else 1
        if st in'iun':w=[0,0,.25,.5,.5][d] if st=='i' else 0
        s[i]*=w
    out[gw]=s
  o=pd.DataFrame(out);o['price']=a.v/10;o['pos']=a.pos;return o


if __name__=='__main__':
  o=model(10,live=True);o['name']=P.web_name;o['total']=o[[11,12,13,14,15]].sum(axis=1)
  print(o.sort_values('total',ascending=False).head(15).round(1).to_string())
  # scoring rules check: must be 100%
  c=g.minutes
  s=(c>0)*1+(c>=60)*1+g.goals_scored*g.pos.map(GP)+g.assists*3+g.clean_sheets*g.pos.map(CS)-g.goals_conceded.floordiv(2)*g.pos.isin(['GKP','DEF'])+g.saves.floordiv(3)*(g.pos=='GKP')+g.bonus-g.yellow_cards-3*g.red_cards-2*g.own_goals-2*g.penalties_missed+5*g.penalties_saved
  d=np.where(g.pos=='DEF',g.defensive_contribution>=10,np.where(g.pos=='GKP',False,g.defensive_contribution>=12))*2
  print('scoring rows matched:',int((g.total_points==s+d).sum()),'of',len(g))
