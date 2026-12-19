(() => {
  const $ = (id) => document.getElementById(id);
  let currentProfile = null;
  const labels = {battery:"Battery",rectifier:"Rectifier",smps:"SMPS",dg:"Diesel Generator",solar:"Solar"};
  const text = (v) => v === null || v === undefined || v === "" ? "—" : String(v);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const pretty = (obj) => obj && typeof obj === "object" ? Object.entries(obj).map(([k,v]) => `${k.replace(/_/g," ")}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(" · ") : "Not configured";

  function card(title, rows) {
    return `<article class="telecom-info-block"><h3>${esc(title)}</h3>${rows.map(([k,v])=>`<div class="telecom-info-row"><span>${esc(k)}</span><strong>${esc(text(v))}</strong></div>`).join("")}</article>`;
  }
  function render(profile) {
    currentProfile = profile;
    const root = $("telecomProfileCard"); if (!root) return;
    $("telecomProfileName").textContent = profile.site_name || profile.site_id;
    $("telecomProfileMeta").textContent = `${profile.site_id} · ${profile.network_type || "Network not specified"}`;
    const blocks = [
      card("Location & Landowner", [["Address",profile.address],["Latitude",profile.latitude],["Longitude",profile.longitude],["Landowner",profile.landowner_name],["Phone",profile.landowner_phone]]),
      card("Battery", [["Make",profile.battery?.make],["Model / Type",profile.battery?.model || profile.battery?.type],["Capacity per battery (Ah)",profile.battery?.capacity_ah],["Quantity",profile.battery?.quantity],["Site load",profile.battery?.site_load]]) ,
      card("Rectifier", [["Make",profile.rectifier?.make],["Model",profile.rectifier?.model],["Capacity per module (kW)",profile.rectifier?.capacity_kw],["Quantity",profile.rectifier?.quantity],["Total capacity (kW)",Number(profile.rectifier?.capacity_kw||0)*Number(profile.rectifier?.quantity||0) || null]]),
      card("SMPS", [["Make",profile.smps?.make],["Model",profile.smps?.model],["Capacity (kW)",profile.smps?.capacity_kw]]),
      ...(profile.dg ? [card("Diesel Generator", [["Make",profile.dg.make],["Capacity (KVA)",profile.dg.kva],["GCU make",profile.dg.gcu_make]])] : []),
      ...(profile.solar ? [card("Solar", [["MPPT type",profile.solar.mppt_type],["MPPT make / model",[profile.solar.mppt_make,profile.solar.mppt_model].filter(Boolean).join(" / ")],["MPPT capacity (kW)",profile.solar.mppt_capacity_kw],["MPPT quantity",profile.solar.mppt_quantity],["Panel wattage (W)",profile.solar.panel_wattage],["Panel count",profile.solar.panel_count],["Panel capacity (kW)",Number(profile.solar.panel_wattage||0)*Number(profile.solar.panel_count||0)/1000 || null]])] : [])
    ];
    $("telecomProfileContent").innerHTML = blocks.join("");
    const map = $("telecomMapLink");
    if (profile.latitude != null && profile.longitude != null) { map.href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(profile.latitude+","+profile.longitude)}`; map.classList.remove("hidden"); }
    else { map.classList.add("hidden"); }
    root.classList.remove("hidden");
  }
  function clear() { currentProfile=null; $("telecomProfileCard")?.classList.add("hidden"); $("siteCorrectionForm")?.classList.add("hidden"); }
  function setValue(id,v) { const el=$(id); if(el) el.value = v == null ? "" : typeof v === "object" ? JSON.stringify(v,null,2) : String(v); }
  function initForm() {
    $("openCorrectionForm")?.addEventListener("click",()=>{
      if(!currentProfile)return;
      // Keep proposal fields empty: current values are already visible in the
      // profile card. Prefilling the site name caused unchanged data to be
      // submitted as a correction even when the employee changed nothing.
      setValue("correctionSiteName",""); setValue("correctionNetwork","");
      setValue("correctionAddress",""); setValue("correctionLandowner",""); setValue("correctionPhone","");
      setValue("correctionLatitude",""); setValue("correctionLongitude","");
      for(const key of Object.keys(labels)) setValue("correction"+key[0].toUpperCase()+key.slice(1),"");
      $("siteCorrectionForm").classList.remove("hidden"); $("correctionMessage").textContent="";
    });
    $("cancelCorrection")?.addEventListener("click",()=>$("siteCorrectionForm").classList.add("hidden"));
    $("siteCorrectionForm")?.addEventListener("submit",async e=>{
      e.preventDefault(); if(!currentProfile)return;
      const changes=[]; const add=(field,id,parse=false)=>{const v=$(id).value.trim();if(v!=""){if(parse){let obj;try{obj=JSON.parse(v);}catch{throw new Error(`${field} must be valid JSON.`);}changes.push({field_path:field,value:obj});}else changes.push({field_path:field,value:v});}};
      try {
        add("site_name","correctionSiteName"); add("network_type","correctionNetwork"); add("address","correctionAddress"); add("landowner_name","correctionLandowner"); add("landowner_phone","correctionPhone");
        add("latitude","correctionLatitude"); add("longitude","correctionLongitude");
        for(const key of Object.keys(labels)) add(key,"correction"+key[0].toUpperCase()+key.slice(1),true);
        if(!changes.length) throw new Error("Enter at least one proposed change.");
        const msg=$("correctionMessage"); msg.textContent="Submitting...";
        const res=await fetch("/api/site-change-request",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({site_id:currentProfile.site_id,employee_name:$("correctionEmployeeName").value,employee_id:$("correctionEmployeeId").value,note:$("correctionNote").value,changes})});
        const data=await res.json(); if(!res.ok||!data.success)throw new Error(data.error||"Could not submit request.");
        msg.textContent="Correction request submitted. The official site record will change only after admin approval."; msg.className="message success-message";
        e.target.reset();
      } catch(err) { const msg=$("correctionMessage"); msg.textContent=err.message; msg.className="message error-message"; }
    });
  }
  window.renderTelecomProfile=render; window.clearTelecomProfile=clear;
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initForm);else initForm();
})();
