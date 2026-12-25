#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct{float x,y,z;}V;typedef struct{float d;V c;}S;
#define v(a,b,e) ((V){a,b,e})
static inline V add(V a,V b){return v(a.x+b.x,a.y+b.y,a.z+b.z);}static inline V sb(V a,V b){return v(a.x-b.x,a.y-b.y,a.z-b.z);}static inline V mul(V a,float s){return v(a.x*s,a.y*s,a.z*s);}
static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}static inline float len(V a){return sqrtf(dot(a,a));}static inline V nrm(V a){return mul(a,1/(len(a)+1e-9f));}
static inline float cl(float x,float a,float b){return x<a?a:x>b?b:x;}static inline float mx(float a,float b){return a>b?a:b;}static inline float mn(float a,float b){return a<b?a:b;}
static inline V ry(V p,float a){float c=cosf(a),s=sinf(a);return v(c*p.x-s*p.z,p.y,s*p.x+c*p.z);}static inline V rx(V p,float a){float c=cosf(a),s=sinf(a);return v(p.x,c*p.y-s*p.z,s*p.y+c*p.z);}static inline V rz(V p,float a){float c=cosf(a),s=sinf(a);return v(c*p.x-s*p.y,s*p.x+c*p.y,p.z);}
static float box(V p,V c,V h,float r){p=sb(p,c);float x=fabsf(p.x)-h.x+r,y=fabsf(p.y)-h.y+r,z=fabsf(p.z)-h.z+r;return len(v(mx(x,0),mx(y,0),mx(z,0)))+mn(mx(x,mx(y,z)),0)-r;}
static float cy(V p,V c,float R,float h,float r){p=sb(p,c);float a=hypotf(p.x,p.z)-R+r,b=fabsf(p.y)-h+r;return hypotf(mx(a,0),mx(b,0))+mn(mx(a,b),0)-r;}
static float cx(V p,V c,float R,float h,float r){p=sb(p,c);return cy(v(p.y,p.x,p.z),v(0,0,0),R,h,r);}static float cz(V p,V c,float R,float h,float r){p=sb(p,c);return cy(v(p.x,p.z,p.y),v(0,0,0),R,h,r);}
static float cap(V p,V a,V b,float ra,float rb){V q=sb(p,a),e=sb(b,a);float t=cl(dot(q,e)/dot(e,e),0,1);return len(sb(q,mul(e,t)))-ra+(ra-rb)*t;}
static float el(V p,V c,V r){p=sb(p,c);float k=len(v(p.x/r.x,p.y/r.y,p.z/r.z)),m=len(v(p.x/r.x/r.x,p.y/r.y/r.y,p.z/r.z/r.z));return m<1e-6?-mn(r.x,mn(r.y,r.z)):k*(k-1)/m;}
static float torY(V p,V c,float R,float r){p=sb(p,c);return hypotf(hypotf(p.x,p.z)-R,p.y)-r;}static float torZ(V p,V c,float R,float r){p=sb(p,c);return hypotf(hypotf(p.x,p.y)-R,p.z)-r;}
static float shard(V p,V b,float yaw,float tilt,float R,float h){p=sb(p,b);p=ry(p,yaw);p=rz(p,tilt);float a=0;for(int i=0;i<3;i++){float t=i*1.0472f+.3f;a=mx(a,fabsf(p.x*cosf(t)+p.z*sinf(t)));}float body=mx(a-R,-p.y-.2f),tip=(a*.9f+(p.y-h)*.42f);return mx(body,tip)*.86f;}
static _Thread_local S R;static void U(float d,V c){if(d<R.d){R.d=d;R.c=c;}}
static void B(float d,V c,float k){float h=cl(.5f+.5f*(R.d-d)/k,0,1);R.d=R.d+(d-R.d)*h-k*h*(1-h);R.c=add(mul(R.c,1-h),mul(c,h));}
static void C(float d){if(-d>R.d)R.d=-d;}static void P(float d,V c){if(d<0)R.c=c;}
static V hx(int c){return v(powf((c>>16)/255.f,2.2f),powf((c>>8&255)/255.f,2.2f),powf((c&255)/255.f,2.2f));}
static float ns(V p){return sinf(p.x*7.1f+sinf(p.z*5.3f))*sinf(p.y*6.3f+sinf(p.x*4.1f))*sinf(p.z*6.7f+sinf(p.y*5.9f));}
#define H hx
static void rift_core(V p){float r=hypotf(p.x,p.z),a=atan2f(p.z,p.x);V q=p;float k=1.5708f;float s=roundf((a-.7854f)/k)*k+.7854f;q=v(r*cosf(a-s),p.y,r*sinf(a-s));
 U(cy(p,v(0,.12,0),1.05,.12,.03),H(0x3b4146));U(cy(p,v(0,.3,0),.92,.1,.03),H(0x59626a));P(fabsf(p.y-.31f)-.045f,(sinf(a*18)>0)?H(0xc9a227):H(0x24272a));
 U(cy(p,v(0,.44,0),.62,.08,.02),H(0x2b3034));U(cy(p,v(0,2.12,0),.9,.13,.04),H(0x59626a));U(cy(p,v(0,2.31,0),.6,.09,.03),H(0x3b4146));U(cy(p,v(0,1.96,0),.62,.06,.02),H(0x2b3034));
 U(box(q,v(.8,1.2,0),v(.09,.85,.13),.02),H(0x6d767d));U(box(q,v(.9,1.2,0),v(.03,.6,.06),.01),H(0xc9a227));U(torY(p,v(0,.85,0),.74,.03),H(0x3b4146));U(torY(p,v(0,1.6,0),.74,.03),H(0x3b4146));
 U(shard(p,v(0,.5,0),.2,.05,.2,1.35),H(0x55e0e6));U(shard(p,v(.13,.5,.1),1.3,-.28,.13,.95),H(0x3bb7d6));U(shard(p,v(-.14,.5,.05),2.2,.32,.13,.85),H(0x49d3dc));U(shard(p,v(.02,.5,-.15),.6,.2,.12,.8),H(0x2f9fc9));
 U(box(p,v(0,.45,.98),v(.24,.42,.09),.03),H(0x343a3f));U(box(p,v(0,.62,1.07),v(.17,.13,.015),.005),H(0x8fd6c4));U(box(p,v(0,.36,1.07),v(.17,.05,.02),.008),H(0xc9a227));
 V m=v(fabsf(p.x),p.y,p.z);U(cap(m,v(.35,2.3,-.3),v(.75,2.3,-.75),.06,.06),H(0x7a4a2c));U(cap(m,v(.75,2.3,-.75),v(.78,.2,-.78),.06,.06),H(0x7a4a2c));}
static void generator(V p){V g=H(0x5c6644),dk=H(0x2a2d2f),y=H(0xc79a24);V m=v(fabsf(p.x),p.y,p.z),mz=v(fabsf(p.x),p.y,fabsf(p.z));
 U(box(p,v(0,.7,0),v(.88,.45,.42),.05),g);U(box(p,v(0,1.17,0),v(.8,.04,.36),.03),H(0x4d563a));
 U(box(mz,v(.45,.16,.4),v(.55,.06,.06),.015),y);U(box(mz,v(.8,.06,.4),v(.12,.06,.1),.02),dk);
 U(cap(mz,v(.95,.16,.44),v(.95,1.24,.44),.03,.03),y);U(cap(m,v(.95,1.24,-.44),v(.95,1.24,.44),.03,.03),y);U(cap(mz,v(0,1.24,.44),v(.95,1.24,.44),.03,.03),y);
 C(box(p,v(.42,.72,.44),v(.34,.33,.05),.01));U(box(p,v(.42,.72,.4),v(.33,.32,.02),.01),dk);for(int i=0;i<3;i++)U(cz(p,v(.24+i*.18,.9,.43),.065,.025,.01),H(0xd9d5c6));U(box(p,v(.33,.65,.43),v(.2,.09,.015),.005),H(0x6e8f86));U(cz(p,v(.64,.62,.44),.05,.03,.01),H(0xb03528));
 for(int i=0;i<6;i++){U(box(p,v(-.4,.42+i*.11,.43),v(.36,.028,.025),.01),H(0x495238));U(box(p,v(0,.42+i*.11,-.43),v(.6,.028,.025),.01),H(0x495238));}
 for(int i=0;i<5;i++)U(box(m,v(.89,.45+i*.12,0),v(.025,.03,.28),.01),H(0x495238));
 U(cy(p,v(-.5,1.28,-.08),.07,.16,.02),H(0x4a4644));U(cap(p,v(-.5,1.42,-.08),v(-.5,1.46,.02),.065,.06),H(0x4a4644));U(cy(p,v(.35,1.23,.05),.09,.04,.02),H(0xb03528));}
static void vending(V p){V b=H(0x8c3b33),dk=H(0x26282a);U(box(p,v(0,.99,0),v(.5,.93,.4),.04),b);U(box(p,v(0,.05,0),v(.46,.05,.36),.01),dk);
 C(box(p,v(-.12,1.12,.42),v(.31,.6,.16),.02));U(box(p,v(-.12,1.12,.27),v(.31,.6,.02),.005),H(0x3a3f40));int c[6]={0xb8a24a,0x4d7f7a,0xa9502f,0x5a6f9a,0x7f8f4a,0xb0aca0};
 for(int j=0;j<5;j++){U(box(p,v(-.12,.6+j*.23,.33),v(.31,.012,.06),.004),H(0x9a9d9d));for(int i=0;i<5;i++){if((i*3+j*5)%7==2)continue;U(cy(p,v(-.35+i*.115,.7+j*.23,.34),.04,.085,.015),H(c[(i+j*2)%6]));}}
 U(box(p,v(.35,1.25,.41),v(.1,.28,.025),.01),H(0xbcbdb8));U(box(p,v(.35,1.42,.435),v(.07,.05,.01),.004),H(0x6fb0a0));for(int i=0;i<9;i++)U(box(p,v(.3+(i%3)*.05,1.3-(i/3)*.06,.437),v(.017,.02,.008),.004),dk);U(box(p,v(.35,1.04,.435),v(.05,.012,.01),.003),dk);
 C(box(p,v(-.12,.32,.42),v(.3,.1,.1),.02));U(box(p,v(-.12,.32,.34),v(.29,.095,.01),.005),dk);U(box(p,v(0,1.84,.4),v(.46,.07,.03),.015),H(0xd8d0ba));
 for(int i=0;i<7;i++)U(box(p,v(0,.3+i*.08,-.4),v(.32,.015,.02),.006),H(0x6b2d27));U(box(p,v(0,1.35,-.4),v(.4,.38,.012),.01),H(0x7c342d));}
static void console(V p){V o=H(0x4c5247),dk=H(0x2a2d2f);V m=v(fabsf(p.x),p.y,p.z);U(box(m,v(.62,.38,0),v(.3,.34,.38),.04),o);U(box(m,v(.62,.38,.385),v(.24,.27,.012),.006),H(0x3c4139));for(int i=0;i<2;i++)U(box(m,v(.62,.27+i*.23,.4),v(.09,.02,.02),.01),H(0xa7a292));
 U(box(p,v(0,.78,0),v(.96,.05,.46),.02),H(0x6a7063));U(box(m,v(.62,.03,0),v(.32,.03,.4),.01),dk);U(box(p,v(0,.42,-.3),v(.34,.3,.03),.01),H(0x3c4139));
 V q=rx(sb(p,v(0,1.1,-.16)),.18);U(box(q,v(0,0,0),v(.46,.27,.05),.02),dk);U(box(q,v(0,.01,.05),v(.41,.22,.008),.004),H(0x3f8f86));U(box(q,v(-.12,.03,.057),v(.15,.1,.004),.002),H(0x8fd6b0));U(box(q,v(.2,-.04,.057),v(.12,.07,.004),.002),H(0xd08a3a));
 for(int s=-1;s<2;s+=2){V w=ry(sb(p,v(s*.7f,1.06,-.12)),s*.42f);U(box(w,v(0,0,0),v(.21,.21,.045),.02),dk);U(box(w,v(0,0,.045),v(.175,.17,.008),.004),s<0?H(0x4d7a9a):H(0x3f8f86));U(cap(w,v(0,-.2,-.02),v(0,-.27,-.02),.03,.03),dk);}
 U(cap(p,v(0,.8,-.2),v(0,.9,-.2),.05,.05),dk);V k=rx(sb(p,v(0,.85,.24)),-.1);U(box(k,v(0,0,0),v(.36,.025,.13),.01),H(0x33373a));for(int i=0;i<10;i++)for(int j=0;j<3;j++)U(box(k,v(-.31+i*.069,.03,-.08+j*.075),v(.026,.012,.028),.005),H(0x777c7d));
 U(cy(p,v(.62,.87,.24),.08,.04,.02),H(0xb03528));U(box(p,v(-.62,.86,.22),v(.13,.03,.1),.01),H(0x8a8d86));U(cap(p,v(.88,.8,-.38),v(.88,1.62,-.38),.016,.01),dk);U(cap(p,v(-.88,.8,-.38),v(-.88,1.4,-.38),.016,.01),dk);U(el(p,v(-.88,1.42,-.38),v(.05,.05,.05)),H(0xc79a24));}
static void gurney(V p){V st=H(0xa3aaad),dk=H(0x2f3335);V m=v(p.x,p.y,fabsf(p.z)),mm=v(fabsf(p.x),p.y,fabsf(p.z));V q=v(p.z,p.y,p.x);(void)q;
 U(box(p,v(.12,.72,0),v(.82,.07,.31),.05),H(0x4f7f82));V b=rz(sb(p,v(-.62,.74,0)),.6);U(box(b,v(-.24,.03,0),v(.36,.065,.31),.05),H(0x4f7f82));U(box(b,v(-.36,.12,0),v(.14,.05,.22),.05),H(0xd9d6cb));
 U(box(p,v(0,.6,0),v(.95,.03,.3),.015),st);U(box(p,v(.3,.8,0),v(.5,.025,.32),.02),H(0xc9c5b6));
 U(cap(mm,v(.75,.6,.27),v(.75,.16,.27),.028,.028),st);U(cap(m,v(-.75,.18,.27),v(.75,.18,.27),.022,.022),st);U(cap(mm,v(.0,.4,.26),v(.75,.2,.26),.018,.018),st);U(cap(mm,v(.75,.18,-.27),v(.75,.18,.27),.022,.022),st);
 U(cz(mm,v(.75,.09,.27),.09,.03,.015),dk);U(cz(mm,v(.75,.09,.27),.035,.036,.01),st);
 U(cap(m,v(-.25,.98,.36),v(.45,.98,.36),.02,.02),st);for(int i=0;i<4;i++)U(cap(m,v(-.22+i*.21,.64,.36),v(-.22+i*.21,.98,.36),.013,.013),st);
 U(cap(p,v(.9,.6,-.28),v(.9,1.85,-.28),.018,.015),st);U(cap(p,v(.9,1.85,-.45),v(.9,1.85,-.11),.013,.013),st);U(box(p,v(.9,1.66,-.13),v(.03,.13,.075),.03),H(0xc9c08c));U(cap(p,v(.9,1.52,-.13),v(.75,.85,-.2),.008,.008),H(0xc9c08c));
 U(box(p,v(-.1,.3,0),v(.28,.09,.2),.02),H(0xb5662f));U(cz(p,v(.42,.32,0),.09,.22,.05),H(0x3f7a4e));}
static void dumpster(V p){V g=H(0x47605a),dk=H(0x2b2e2f);float t=cl((p.y-.18f)/1.0f,0,1);V q=v(p.x,p.y,p.z*(1.12f-.12f*t));U(box(q,v(0,.68,0),v(.92,.5,.5),.02)*.9f,g);C(box(q,v(0,1.05,0),v(.86,.4,.44),.02)*.9f);U(box(q,v(0,.75,0),v(.86,.03,.44),.01),H(0x2a2622));
 U(box(p,v(0,1.18,.5),v(.96,.04,.04),.01),H(0x3a504b));U(box(p,v(0,1.18,-.5),v(.96,.04,.04),.01),H(0x3a504b));V m=v(fabsf(p.x),p.y,p.z),mz=v(fabsf(p.x),p.y,fabsf(p.z));U(box(m,v(.93,1.18,0),v(.035,.04,.5),.01),H(0x3a504b));
 for(int i=0;i<3;i++)U(box(v(p.x,p.y,fabsf(q.z)),v(-.5+i*.5,.66,.5),v(.045,.46,.04),.01),H(0x3f5650));U(box(m,v(.99,.72,0),v(.09,.09,.34),.02),H(0x3a504b));C(box(m,v(1.05,.72,0),v(.1,.05,.29),.01));
 V a=rx(sb(p,v(-.47,1.22,-.5)),.16);U(box(a,v(0,.0,.52),v(.44,.025,.53),.015),dk);V b=rx(sb(p,v(.47,1.24,-.52)),-1.75);U(box(b,v(0,0,.42),v(.44,.025,.46),.015),dk);for(int i=0;i<3;i++)U(box(a,v(-.28+i*.28,.025,.52),v(.03,.015,.46),.01),H(0x3a3d3e));
 U(cx(mz,v(.72,.1,.36),.1,.04,.02),dk);U(box(mz,v(.72,.2,.36),v(.06,.05,.06),.01),H(0x6a6f70));
 V bl=H(0x1f2123);B(el(p,v(.35,1.02,.05),v(.32,.24,.3)),bl,.05);B(el(p,v(.05,.98,.15),v(.28,.22,.25)),H(0x2a2d30),.04);U(box(ry(p,.4),v(.45,1.06,.25),v(.2,.14,.16),.01),H(0x9a7b52));}
static void forklift(V p){V y=H(0xc98f1f),dk=H(0x2a2c2e),st=H(0x6b7072);V m=v(fabsf(p.x),p.y,p.z);
 U(box(p,v(0,.62,-.5),v(.52,.32,.62),.09),y);U(box(p,v(0,.72,-1.02),v(.52,.36,.2),.12),H(0x3a3d3f));U(box(p,v(0,.42,.15),v(.5,.12,.5),.04),y);U(box(p,v(0,.55,.1),v(.44,.03,.34),.01),dk);U(box(p,v(0,.75,.55),v(.46,.3,.07),.03),y);
 U(cx(m,v(.5,.3,.5),.3,.11,.05),dk);U(cx(m,v(.52,.3,.5),.15,.11,.02),y);U(cx(m,v(.46,.24,-.85),.24,.1,.05),dk);U(cx(m,v(.48,.24,-.85),.12,.1,.02),y);
 U(cap(m,v(.46,.9,.55),v(.42,2.05,.25),.035,.035),dk);U(cap(m,v(.46,.95,-.85),v(.42,2.05,-.6),.035,.035),dk);U(cap(m,v(.42,2.05,-.6),v(.42,2.05,.25),.035,.035),dk);for(int i=0;i<6;i++)U(cap(m,v(0,2.05,-.6+i*.17),v(.42,2.05,-.6+i*.17),.02,.02),dk);
 U(box(p,v(0,1.02,-.25),v(.25,.07,.25),.05),dk);V b=rx(sb(p,v(0,1.32,-.52)),.15);U(box(b,v(0,0,0),v(.24,.28,.06),.05),dk);V w=rx(sb(p,v(0,1.2,.3)),.9);U(torY(w,v(0,0,0),.16,.02),dk);U(cap(p,v(0,.95,.48),v(0,1.2,.3),.03,.025),dk);
 U(box(m,v(.3,1.05,.72),v(.05,1.02,.06),.01),st);U(box(m,v(.2,1.0,.76),v(.035,.95,.05),.01),H(0x55595b));U(box(p,v(0,2.04,.72),v(.35,.04,.05),.01),st);U(box(p,v(0,1.2,.72),v(.35,.03,.04),.01),st);U(cy(p,v(0,1.0,.72),.05,.85,.01),H(0xa9adad));
 U(box(p,v(0,.28,.85),v(.46,.05,.03),.01),dk);U(box(p,v(0,.55,.85),v(.46,.05,.03),.01),dk);U(box(m,v(.25,.32,.87),v(.06,.27,.03),.01),H(0x4a4d4f));U(box(m,v(.25,.08,1.25),v(.06,.03,.4),.01),H(0x4a4d4f));U(cz(m,v(.38,1.0,.6),.07,.05,.02),H(0xe2dcc0));U(cy(p,v(0,2.13,-.45),.06,.05,.02),H(0xc4622a));}
static void crystal(V p){float n=ns(mul(p,.9f))*.05f;U(el(p,v(0,-.12,0),v(1.0,.34,.9))+n,H(0x44413f));for(int i=0;i<9;i++){float a=i*.698f;V q=ry(sb(p,v(cosf(a)*.78f,.08,sinf(a)*.68f)),a*1.7f);U(box(rz(q,.35),v(0,0,0),v(.17,.07,.13),.02),i%2?H(0x55514e):H(0x393736));}
 V a=H(0x8a6fd0),b=H(0x6f8fe0),c=H(0xb08be0),d=H(0x58b8d8);U(shard(p,v(0,.0,0),.3,.04,.29,2.0),b);U(shard(p,v(.28,.0,.1),1.1,-.34,.2,1.45),a);U(shard(p,v(-.3,.0,.05),2.4,.42,.2,1.35),c);U(shard(p,v(.05,.0,-.3),.7,.3,.19,1.3),a);U(shard(p,v(.1,.0,.36),-.4,-.42,.16,1.05),d);U(shard(p,v(-.22,.0,.34),1.8,.55,.13,.85),b);U(shard(p,v(.48,.0,-.18),.2,-.7,.13,.95),c);U(shard(p,v(-.5,.0,-.2),3.0,.8,.12,.85),a);
 for(int i=0;i<10;i++){float t=i*.63f+.2f;U(shard(p,v(cosf(t)*.62f,.03,sinf(t)*.55f),t,cosf(t)*-.5f,.06,.38),i%3?c:d);}}
static void mossback(V p){V m=v(fabsf(p.x),p.y,p.z);V sk=H(0x6b6048),ms=H(0x56702f),ms2=H(0x7a8c3c),st=H(0x7b776c);
 R.d=el(p,v(0,1.15,-.15),v(1.02,.8,1.45));R.c=sk;B(el(p,v(0,1.0,1.25),v(.5,.45,.55)),sk,.35);B(el(p,v(0,.92,1.78),v(.4,.33,.42)),H(0x7a6e54),.2);B(el(p,v(0,.78,2.02),v(.33,.2,.25)),H(0x877a5e),.12);B(el(m,v(.24,1.12,1.92),v(.11,.09,.13)),H(0x7a6e54),.06);U(el(m,v(.29,1.07,2.0),v(.05,.05,.05)),H(0x17140f));
 float sh=el(p,v(0,1.35,-.2),v(1.22,1.0,1.55))+ns(mul(p,.75f))*.09f;sh=mx(sh,1.0f+.12f*sinf(p.z*4+p.x*3)-p.y);B(sh,ms,.06);if(ns(mul(p,1.7f))>.12f&&p.y>1.25f)R.c=mul(add(R.c,ms2),.5f);
 float zz[2]={.85f,-1.0f};for(int i=0;i<2;i++){B(cap(m,v(.72,.95,zz[i]),v(.88,.42,zz[i]+.05f),.36,.3),sk,.2);B(cap(m,v(.88,.42,zz[i]+.05f),v(.9,.15,zz[i]+.08f),.3,.32),H(0x5f553f),.12);for(int j=0;j<3;j++)U(el(m,v(.72+j*.17f,.08,zz[i]+.36f-.03f*abs(j-1)),v(.08,.08,.11)),H(0x2f2a22));}
 B(cap(p,v(0,.85,-1.5),v(0,.45,-2.0),.24,.08),sk,.2);U(el(p,v(.45,2.2,-.5),v(.32,.24,.36))+ns(mul(p,2))*.02f,st);U(el(p,v(-.5,2.15,.25),v(.26,.2,.3))+ns(mul(p,2))*.02f,H(0x6b685f));U(el(p,v(-.35,2.1,-.95),v(.2,.18,.22)),st);
 V bk=H(0x5b4630);U(cap(p,v(-.05,2.2,-.2),v(.05,2.75,-.25),.09,.06),bk);U(cap(p,v(.03,2.65,-.24),v(.32,2.95,-.1),.045,.03),bk);U(cap(p,v(.03,2.6,-.24),v(-.28,2.92,-.35),.045,.03),bk);U(el(p,v(.05,3.02,-.22),v(.42,.26,.4))+ns(mul(p,2.4f))*.05f,ms2);U(el(p,v(.38,2.98,-.08),v(.22,.17,.22)),ms);U(el(p,v(-.32,2.95,-.36),v(.24,.18,.24)),ms);
 for(int i=0;i<5;i++){float t=i*1.3f;U(cap(p,v(.8*cosf(t),2.0,-.2+1.0*sinf(t)),v(.86*cosf(t),2.14,-.2+1.05*sinf(t)),.025,.02),H(0xd8cfae));U(el(p,v(.87*cosf(t),2.15,-.2+1.06*sinf(t)),v(.09,.05,.09)),H(0xb5533a));}}
static void lampjaw(V p){V m=v(fabsf(p.x),p.y,p.z);V sk=H(0x4e4a4a),be=H(0x877a6c),dk=H(0x35312f);
 R.d=el(p,v(0,1.05,-.45),v(.5,.48,.85));R.c=sk;B(el(p,v(0,1.12,.35),v(.56,.5,.6)),sk,.25);B(el(p,v(0,.66,.5),v(.56,.26,.66)),be,.12);B(el(p,v(0,.85,-.35),v(.4,.34,.75)),be,.2);
 C(el(p,v(0,.9,.92),v(.47,.15,.62)));V r=H(0x7a2f30);if(el(p,v(0,.9,.9),v(.52,.19,.68))<0)R.c=r;
 for(int i=0;i<7;i++){float t=-1.15f+i*.383f;float x=sinf(t)*.47f,z=.5f+cosf(t)*.56f;float l=i%2?.2f:.29f;U(cap(p,v(x,.72,z),v(x*.97f,.74f+l,z+.03f),.04,.007),H(0xddd3b4));U(cap(p,v(x*.93f,1.09,z-.05f),v(x*.95f,1.07f-l*.72f,z),.035,.007),H(0xddd3b4));}
 U(el(m,v(.36,1.4,.6),v(.085,.075,.085)),H(0xcfcfc0));U(el(m,v(.385,1.41,.66),v(.035,.04,.035)),H(0x161616));B(cap(m,v(.22,1.55,.5),v(.42,1.52,.45),.06,.05),dk,.05);
 V a=v(0,1.55,.3),b=v(0,2.15,.35),c=v(0,2.42,.8),d=v(0,2.25,1.2),e=v(0,1.98,1.28);B(cap(p,a,b,.09,.055),dk,.12);B(cap(p,b,c,.055,.045),dk,.05);B(cap(p,c,d,.045,.035),dk,.05);B(cap(p,d,e,.035,.03),dk,.05);U(el(p,v(0,1.8,1.3),v(.17,.2,.17)),H(0xffd27a));U(torY(p,v(0,1.93,1.29),.09,.035),dk);
 float zz[2]={.25f,-.9f};for(int i=0;i<2;i++){float z=zz[i];B(cap(m,v(.42,.95,z),v(.72,.62,z+(i?-.08f:.12f)),.2,.13),sk,.12);B(cap(m,v(.72,.62,z+(i?-.08f:.12f)),v(.68,.12,z+(i?.1f:.05f)),.12,.09),sk,.06);B(el(m,v(.69,.08,z+.16f),v(.14,.08,.19)),dk,.05);for(int j=0;j<3;j++)U(cap(m,v(.61+j*.08f,.06,z+.3f),v(.6+j*.09f,.02,z+.42f),.03,.006),H(0xddd3b4));}
 B(cap(p,v(0,1.05,-1.1),v(0,.75,-1.75),.25,.09),sk,.2);B(cap(p,v(0,.75,-1.75),v(0,.8,-2.05),.09,.03),sk,.06);for(int i=0;i<7;i++){float z=.1f-i*.23f;U(cap(p,v(0,1.5f-.012f*i*i,z),v(0,1.68f-.022f*i*i,z-.12f),.05,.01),dk);}}
static void boiler_saint(V p){V m=v(fabsf(p.x),p.y,p.z);V ir=H(0x4b4643),br=H(0x9c7434),cl_=H(0x6e5f4c);
 float R0=.42f+.2f*cl((.95f-p.y)/.95f,0,1);float a=atan2f(p.z,p.x);float robe=cy(p,v(0,.5,0),R0+.022f*sinf(a*14),.48,.05)*.8f;U(robe,cl_);U(cy(p,v(0,.98,0),.47,.045,.02),br);
 U(el(p,v(0,1.38,0),v(.55,.5,.47)),ir);U(torY(p,v(0,1.38,0),.545,.028),br);for(int i=0;i<14;i++){float t=i*.4488f;U(el(p,v(.55*cosf(t),1.38,.475*sinf(t)),v(.03,.03,.03)),br);}
 U(cz(p,v(0,1.36,.44),.25,.07,.03),H(0x2e2b29));U(cz(p,v(0,1.36,.47),.17,.06,.02),H(0xff9a3c));for(int i=0;i<4;i++)U(box(p,v(-.12+i*.08,1.36,.53),v(.014,.17,.014),.005),H(0x2e2b29));U(torZ(p,v(0,1.36,.51),.23,.025),br);
 U(cz(p,v(.33,1.68,.33),.09,.05,.015),br);U(cz(p,v(.33,1.68,.36),.07,.035,.01),H(0xe6dfc8));U(cap(p,v(.33,1.68,.4),v(.365,1.72,.4),.009,.006),H(0xb03528));
 B(cap(m,v(.5,1.62,0),v(.72,1.3,.05),.17,.13),H(0x3d3937),.05);U(el(m,v(.56,1.68,0),v(.2,.16,.2)),br);B(cap(m,v(.72,1.3,.05),v(.6,1.0,.36),.13,.1),cl_,.04);U(cap(m,v(.63,1.06,.3),v(.6,1.0,.38),.125,.12),br);U(el(m,v(.57,.96,.46),v(.09,.08,.11)),ir);
 U(cap(p,v(0,1.8,.04),v(0,1.92,.08),.16,.14),H(0x3d3937));U(el(p,v(0,2.05,.06),v(.24,.26,.27)),cl_);C(el(p,v(0,2.03,.27),v(.165,.2,.16)));U(el(p,v(0,2.02,.12),v(.17,.2,.14)),H(0x26211e));U(el(m,v(.065,2.05,.25),v(.035,.022,.03)),H(0xffa040));U(cap(m,v(0,1.9,.26),v(.05,1.9,.25),.022,.018),br);
 U(torZ(p,v(0,2.12,-.14),.33,.022),br);for(int i=0;i<12;i++){float t=i*.5236f;U(cap(p,v(.33*cosf(t),2.12+.33*sinf(t),-.14),v(.42*cosf(t),2.12+.42*sinf(t),-.14),.016,.006),br);}
 U(cap(m,v(.22,1.5,-.38),v(.24,2.18,-.42),.075,.07),ir);U(cy(m,v(.24,2.2,-.42),.095,.035,.01),br);U(cap(p,v(-.48,1.2,.2),v(-.52,.75,.38),.035,.035),br);U(torZ(ry(sb(p,v(.0,1.36,-.5)),0),v(0,0,0),.13,.022),H(0xa03a2a));U(cap(p,v(0,1.36,-.42),v(0,1.36,-.5),.03,.03),br);U(cap(m,v(0,1.36,-.5),v(.13,1.36,-.5),.013,.013),H(0xa03a2a));U(box(m,v(.17,.05,.3),v(.12,.06,.2),.04),H(0x2e2b29));}
static void kiln_knight(V p){V m=v(fabsf(p.x),p.y,p.z);V ir=H(0x46403d),ho=H(0xe0682a),ed=H(0x6f6661),cy_=H(0x2b2725);
 U(cap(m,v(.17,1.0,0),v(.21,.56,.05),.15,.12),cy_);U(cap(m,v(.21,.56,.05),v(.22,.14,-.02),.11,.09),cy_);U(cap(m,v(.19,.92,.02),v(.21,.64,.05),.175,.15),ir);U(el(m,v(.215,.56,.1),v(.13,.12,.12)),ed);U(cap(m,v(.215,.44,.03),v(.22,.16,.0),.15,.125),ir);U(box(m,v(.225,.07,.08),v(.12,.07,.2),.05),ir);U(cap(m,v(.215,.42,.15),v(.22,.18,.12),.022,.018),ho);
 U(el(p,v(0,1.02,0),v(.3,.17,.22)),cy_);for(int i=0;i<3;i++)U(box(m,v(.17,.98-i*.09,.0),v(.16+i*.015,.055,.23),.03),i%2?ed:ir);
 R.d=mn(R.d,99);U(el(p,v(0,1.42,.0),v(.4,.36,.29)),ir);U(el(p,v(0,1.18,.02),v(.29,.14,.23)),ed);C(box(p,v(0,1.42,.3),v(.018,.24,.09),.005));for(int i=0;i<3;i++){float y=1.3f+i*.12f;C(box(m,v(.14,y,.3),v(.1,.016,.1),.005));}U(el(p,v(0,1.41,.0),v(.36,.31,.245)),ho);
 U(el(m,v(.47,1.62,0),v(.23,.19,.23)),ir);U(torY(rz(sb(m,v(.5,1.54,0)),-.35),v(0,0,0),.21,.025),ed);U(cap(m,v(.5,1.5,0),v(.6,1.2,.04),.1,.09),cy_);U(cap(m,v(.51,1.45,0),v(.585,1.27,.03),.125,.115),ir);U(el(m,v(.605,1.19,.03),v(.105,.1,.1)),ho);U(cap(m,v(.61,1.12,.06),v(.62,.88,.2),.12,.1),ir);U(el(m,v(.62,.8,.24),v(.095,.09,.1)),ed);
 U(cy(p,v(0,1.78,.0),.17,.06,.03),ed);U(el(p,v(0,1.97,.02),v(.19,.23,.22)),ir);C(box(p,v(0,1.99,.22),v(.135,.02,.12),.008));U(el(p,v(0,1.98,.02),v(.165,.13,.185)),ho);U(box(p,v(0,1.9,.23),v(.022,.12,.03),.01),ed);U(cap(p,v(0,2.14,.12),v(0,2.2,-.16),.035,.03),ed);for(int i=0;i<3;i++)C(box(m,v(.09,1.88-i*.035,.22),v(.045,.008,.08),.002));
 U(cap(m,v(.17,1.55,-.24),v(.19,1.98,-.34),.07,.055),ir);U(cy(m,v(.19,2.0,-.345),.07,.03,.01),ed);U(box(p,v(0,1.42,-.27),v(.25,.22,.06),.03),ir);for(int i=0;i<4;i++)U(box(p,v(0,1.28+i*.09,-.33),v(.19,.018,.012),.005),ho);
 V h=sb(p,v(-.62,.8,.24));U(cap(h,v(0,-.55,.0),v(0,.95,.0),.028,.028),H(0x5a4230));U(box(h,v(0,1.0,.0),v(.13,.13,.24),.03),ir);U(box(h,v(0,1.0,.23),v(.145,.145,.035),.02),ho);U(box(h,v(0,1.0,-.23),v(.145,.145,.035),.02),ed);}
typedef void(*F)(V);static F fn;static S ev(V p){R.d=1e9;R.c=v(0,0,0);fn(p);return R;}
struct{char*n;F f;float cx,cy,cz,half;}T[]={{"rift_core",rift_core,0,1.2,0,1.32},{"generator",generator,0,.74,0,1.12},{"vending",vending,0,.96,0,1.06},{"console",console,0,.82,0,1.1},{"gurney",gurney,-.03,.94,0,1.16},{"dumpster",dumpster,0,.95,0,1.3},{"forklift",forklift,0,1.09,.22,1.6},{"crystal",crystal,0,.95,0,1.22},{"mossback",mossback,0,1.62,.0,2.42},{"lampjaw",lampjaw,0,1.23,-.3,1.95},{"boiler_saint",boiler_saint,0,1.27,0,1.42},{"kiln_knight",kiln_knight,0,1.14,0,1.3}};
int main(int c,char**a){int t=-1;for(int i=0;i<12;i++)if(!strcmp(a[1],T[i].n))t=i;if(t<0)return 1;int N=atoi(a[2]),W=N*3,H_=N*2;fn=T[t].f;unsigned char*o=malloc(W*H_*3);float hf=T[t].half;V ce=v(T[t].cx,T[t].cy,T[t].cz);
 V vw[6]={{0,0,1},{1,0,0},{0,0,-1},{-1,0,0},{0,1,0},{.62,.42,.8}};
 #pragma omp parallel for schedule(dynamic,4)
 for(int Y=0;Y<H_;Y++)for(int X=0;X<W;X++){int k=X/N+Y/N*3;V d=nrm(vw[k]);V r=k==4?v(1,0,0):nrm(v(d.z,0,-d.x)),u=k==4?v(0,0,-1):v(d.y*r.z-d.z*r.y,d.z*r.x-d.x*r.z,d.x*r.y-d.y*r.x);V s=v(0,0,0);float al=0;
  for(int q=0;q<4;q++){float px=((X%N)+.25f+.5f*(q&1))/N*2-1,py=1-((Y%N)+.25f+.5f*(q>>1))/N*2;V O=add(ce,add(add(mul(r,px*hf),mul(u,py*hf)),mul(d,hf*2.2f)));float l=0;S h;int hit=0;for(int i=0;i<160;i++){V p=sb(O,mul(d,l));h=ev(p);if(h.d<.0012f){hit=1;break;}l+=h.d*.8f;if(l>hf*4.6f)break;}
   if(!hit){s=add(s,v(.68,.69,.70));continue;}V p=sb(O,mul(d,l));V co=h.c;float e=.0015;V n=nrm(v(ev(add(p,v(e,0,0))).d-ev(sb(p,v(e,0,0))).d,ev(add(p,v(0,e,0))).d-ev(sb(p,v(0,e,0))).d,ev(add(p,v(0,0,e))).d-ev(sb(p,v(0,0,e))).d));
   float ao=0,w=1;for(int i=1;i<=5;i++){float g=.03f*i*i*.6f;ao+=w*(g-ev(add(p,mul(n,g))).d);w*=.6f;}ao=cl(1-1.6f*ao,.25,1);float li=(.62f+.2f*n.y+.3f*mx(0,dot(n,nrm(add(d,add(mul(r,-.5),mul(u,.7)))))))*ao;s=add(s,mul(co,li*1.25f));al++;}
  s=mul(s,.25);unsigned char*z=o+(Y*W+X)*3;z[0]=powf(cl(s.x,0,1),.4545f)*255;z[1]=powf(cl(s.y,0,1),.4545f)*255;z[2]=powf(cl(s.z,0,1),.4545f)*255;}
 printf("P6 %d %d 255\n",W,H_);fwrite(o,1,W*H_*3,stdout);}
