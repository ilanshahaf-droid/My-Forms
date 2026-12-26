try{ var u=JSON.parse(localStorage.getItem("ui_prefs")||"{}"); if(u.theme==="light"||u.theme==="dark") document.documentElement.setAttribute("data-theme",u.theme); }catch(e){}
