import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Ellipse, FancyBboxPatch
N="#1F3A5F"; L="#D9EAF7"
fig=plt.figure(figsize=(11,12.5),dpi=200); ax=fig.add_axes([0,0,1,1]); ax.set_xlim(0,14); ax.set_ylim(0,16); ax.axis("off")
ax.add_patch(FancyBboxPatch((2.2,0.4),9.6,15.0,boxstyle="round,pad=0.02,rounding_size=0.25",fill=False,ec=N,lw=1.4))
ax.text(7,15.05,"Sunrise Bakery Management System",ha="center",fontsize=13,weight="bold",color=N)
def actor(x,y,name):
    ax.add_patch(plt.Circle((x,y+0.55),0.18,fill=False,ec=N,lw=1.6))
    ax.plot([x,x],[y+0.37,y-0.05],c=N,lw=1.6); ax.plot([x-0.28,x+0.28],[y+0.22,y+0.22],c=N,lw=1.6)
    ax.plot([x,x-0.22],[y-0.05,y-0.4],c=N,lw=1.6); ax.plot([x,x+0.22],[y-0.05,y-0.4],c=N,lw=1.6)
    ax.text(x,y-0.65,name,ha="center",fontsize=9.5,color=N,weight="bold")
    return (x,y+0.1)
uc={}
def case(key,x,y,label,white=False):
    ax.add_patch(Ellipse((x,y),2.5,0.62,fc="white" if white else L,ec=N,lw=1.1))
    ax.text(x,y,label,ha="center",va="center",fontsize=8.2); uc[key]=(x,y)
def link(a,k,side):
    x,y=uc[k]; ax.plot([a[0]+(0.3 if side=="L" else -0.3),x+(-1.25 if side=="L" else 1.25)],[a[1],y],c=N,lw=0.8)
def incl(a,b):
    (x1,y1),(x2,y2)=uc[a],uc[b]
    ax.annotate("",xy=(x2-1.25 if x2>x1 else x2+1.25,y2),xytext=(x1+1.25 if x2>x1 else x1-1.25,y1),arrowprops=dict(arrowstyle="->",ls="--",color="#64748B",lw=0.9))
    ax.text((x1+x2)/2+(0.0),(y1+y2)/2+0.14,"«include»",ha="center",fontsize=7.5,color="#64748B")
LX,RX=4.0,10.0
left=[("users","Manage user accounts & roles"),("settings","Manage system settings"),("audit","View audit log"),("reports","View dashboard & reports"),("products","Manage products & prices"),("suppliers","Manage suppliers"),("recipes","Manage recipes"),("plan","Plan daily production"),("cancel","Cancel customer order"),("adjust","Record stock adjustment"),("receive","Receive ingredient delivery"),("ingredients","Maintain ingredients"),("alerts","Monitor low stock & expiry")]
y=14.3
for k,l in left: case(k,LX,y,l); y-=1.03
right=[("viewplan","View production plan"),("record","Record batch output & waste"),("prep","Confirm order preparation"),("sale","Record counter sale"),("avail","Check product availability"),("order","Create customer order"),("status","Update order status"),("register","Register / log in"),("browse","Browse products"),("special","Place (special) order"),("track","Track order status")]
y=14.3
for k,l in right: case(k,RX,y,l); y-=1.22
case("estimate",7.0,uc["plan"][1],"Estimate ingredient needs",True)
case("check",7.0,uc["record"][1],"Check ingredient availability",True)
admin=actor(0.9,12.9,"Administrator"); manager=actor(0.9,8.3,"Bakery Manager"); inv=actor(0.9,3.3,"Inventory Staff")
prod=actor(13.1,13.2,"Production Staff"); sales=actor(13.1,8.6,"Sales Staff"); cust=actor(13.1,2.8,"Customer")
for k in ["users","settings","audit","reports"]: link(admin,k,"L")
for k in ["reports","products","suppliers","recipes","plan","cancel","adjust"]: link(manager,k,"L")
for k in ["adjust","receive","ingredients","alerts"]: link(inv,k,"L")
for k in ["viewplan","record","prep"]: link(prod,k,"R")
for k in ["prep","sale","avail","order","status"]: link(sales,k,"R")
for k in ["register","browse","special","track"]: link(cust,k,"R")
incl("plan","estimate"); incl("record","check")
ax.text(7,0.98,"All staff use cases require the user to be logged in with a role that grants the permission.",ha="center",fontsize=8,style="italic",color="#475569")
ax.text(7,0.62,"Customer use cases are available only while the Administrator has customer access switched on.",ha="center",fontsize=8,style="italic",color="#475569")
fig.savefig("usecase.png",facecolor="white")
