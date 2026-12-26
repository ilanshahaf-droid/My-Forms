// גובה פס הניווט הקבוע – כדי שסרגלים דביקים אחרים ייעצרו מתחתיו
(function(){ const bar = document.querySelector(".modes-bar"); if(!bar) return;
  const set = () => document.documentElement.style.setProperty("--navh", (getComputedStyle(bar).display === "none" ? 0 : bar.offsetHeight) + "px");
  set(); if(window.ResizeObserver) new ResizeObserver(set).observe(bar); addEventListener("resize", set); })();
