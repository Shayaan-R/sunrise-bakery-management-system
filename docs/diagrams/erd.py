import subprocess, collections
def q(s): return [l.split("\t") for l in subprocess.run(["mysql","-usbms","-psbms","-N","-e",s],capture_output=True,text=True).stdout.strip().splitlines()]
cols=q("select table_name,column_name,column_type,column_key,is_nullable from information_schema.columns where table_schema='sbms' and table_name<>'_prisma_migrations' order by table_name,ordinal_position")
fks=q("select table_name,column_name,referenced_table_name from information_schema.key_column_usage where table_schema='sbms' and referenced_table_name is not null")
uni=q("select table_name, min(column_name) from information_schema.statistics where table_schema='sbms' and non_unique=0 and index_name<>'PRIMARY' group by table_name,index_name having count(*)=1")
fkset={(t,c) for t,c,_ in fks}; uset={(t,c) for t,c in uni}
T=collections.OrderedDict()
for t,c,ty,k,n in cols: T.setdefault(t,[]).append((c,ty,k,n))
def short(ty):
    return ty.replace("varchar","varchar").replace("decimal","dec").replace("datetime(3)","datetime").replace("tinyint(1)","bool").replace("int(11)","int")
out=['digraph ERD {','graph [rankdir=LR, splines=spline, nodesep=0.25, ranksep=0.7, pad=0.2, fontname="Helvetica"];','node [shape=plain, fontname="Helvetica", fontsize=9];','edge [color="#1F3A5F", arrowsize=0.8, penwidth=1];']
for t,cs in T.items():
    rows=[f'<tr><td bgcolor="#1F3A5F" colspan="3"><font color="white"><b>{t}</b></font></td></tr>']
    for c,ty,k,n in cs:
        tag="PK" if k=="PRI" else ("FK" if (t,c) in fkset else ("UQ" if (t,c) in uset else ""))
        if (t,c) in fkset and (t,c) in uset: tag="FK,UQ"
        b0,b1=("<b>","</b>") if k=="PRI" else ("","")
        ty2=short(ty)
        if ty2.startswith("enum"): ty2="enum"
        rows.append(f'<tr><td align="left" port="{c}" bgcolor="{"#D9EAF7" if tag else "white"}">{('<font point-size="8">'+tag+'</font>') if tag else " "}</td><td align="left">{b0}{c}{b1}</td><td align="left"><font color="#64748B" point-size="8">{ty2}</font></td></tr>')
    out.append(f'{t} [label=<<table border="0" cellborder="1" cellspacing="0" cellpadding="3" color="#1F3A5F">{"".join(rows)}</table>>];')
for t,c,r in fks:
    one=(t,c) in uset
    out.append(f'{r} -> {t}:{c} [dir=both, arrowtail=teetee, arrowhead={"teeodot" if one else "crowodot"}];')
out.append("}")
open("erd.dot","w").write("\n".join(out))
print(len(T),"tables",len(fks),"fks")
