// ============================================================
// GENERATOR FUEL CALCULATOR - CLOUDFLARE WORKER
// ============================================================

const ACCOUNT_ID = "4b5679a6b80f3058805fa9169e1322cb";

// ============================================================
// GENERATOR CHARTS
// ============================================================

const CHARTS = {

  eicher10: {
    name: "Eicher 10 KVA",
    rows: [
      [0, 0.8, 1.15],
      [0.8, 1.6, 1.30],
      [1.6, 2.0, 1.35],
      [2.0, 2.4, 1.39],
      [2.4, 3.2, 1.68],
      [3.2, 4.0, 1.72],
      [4.0, 4.8, 1.99],
      [4.8, 5.6, 2.22],
      [5.6, 6.0, 2.23],
      [6.0, 6.4, 2.52],
      [6.4, 7.2, 2.71],
      [7.2, 8.0, 2.74]
    ]
  },

  mahindra10: {
    name: "Mahindra 10 KVA",
    rows: [
      [0, 0.8, 1.02],
      [0.8, 1.6, 1.20],
      [1.6, 2.0, 1.28],
      [2.0, 2.4, 1.37],
      [2.4, 3.2, 1.60],
      [3.2, 4.0, 1.79],
      [4.0, 4.8, 1.95],
      [4.8, 5.6, 2.20],
      [5.6, 6.0, 2.30],
      [6.0, 6.4, 2.41],
      [6.4, 7.2, 2.66],
      [7.2, 8.0, 2.84]
    ]
  },

  eicher20: {
    name: "Eicher 20 KVA",
    rows: [
      [0, 1.6, 1.33],
      [1.6, 3.2, 1.63],
      [3.2, 4.0, 1.92],
      [4.0, 4.8, 1.99],
      [4.8, 6.4, 2.29],
      [6.4, 8.0, 2.55],
      [8.0, 9.6, 2.92],
      [9.6, 11.2, 3.10]
    ]
  },

  mahindra20: {
    name: "Mahindra 20 KVA",
    rows: [
      [0, 1.6, 1.70],
      [1.6, 3.2, 1.80],
      [3.2, 4.0, 1.90],
      [4.0, 4.8, 2.64],
      [4.8, 6.4, 2.64],
      [6.4, 8.0, 2.64],
      [8.0, 9.6, 3.48],
      [9.6, 11.2, 3.48]
    ]
  },

  koel20: {
    name: "KOEL 20 KVA",
    rows: [
      [0, 1.6, 1.32],
      [1.6, 3.2, 1.58],
      [3.2, 4.0, 1.78],
      [4.0, 4.8, 1.85],
      [4.8, 6.4, 2.13],
      [6.4, 8.0, 2.42],
      [8.0, 9.6, 2.77],
      [9.6, 11.2, 3.02]
    ]
  }

};


// ============================================================
// BASIC RESPONSE HELPERS
// ============================================================

function json(data, status = 200) {

  return new Response(
    JSON.stringify(data),
    {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
      }
    }
  );

}


function number(value, name) {

  const n = Number(value);

  if (!Number.isFinite(n)) {
    throw new Error(`${name} must be a valid number.`);
  }

  return n;

}
// ============================================================
// NORMALIZE SITE ID
// Converts "I-OR-PNRA-ENB-9028" → "PNRA 9028"
// Returns input unchanged if it doesn't match the pattern.
// ============================================================

function normalizeSiteId(raw) {

  const value =
    String(raw || "").trim();

  if (!value) {
    return "";
  }

  const match =
    value.match(/^I-OR-([A-Z0-9]+)-ENB-(\d+)$/i);

  if (match) {
    return `${match[1].toUpperCase()} ${match[2]}`;
  }

  return value;

}


// ============================================================
// ADMIN AUTHENTICATION
// ============================================================

function checkAdminKey(request, env) {

  const configuredKey =
    String(env.ADMIN_KEY || "").trim();

  if (!configuredKey) {

    return {
      ok: false,
      response: json(
        {
          success: false,
          error: "Admin key is not configured."
        },
        500
      )
    };

  }

  const suppliedKey =
    String(
      request.headers.get("X-Admin-Key") || ""
    ).trim();

  if (!suppliedKey) {

    return {
      ok: false,
      response: json(
        {
          success: false,
          error: "Admin key is required."
        },
        401
      )
    };

  }

  if (suppliedKey !== configuredKey) {

    return {
      ok: false,
      response: json(
        {
          success: false,
          error: "Invalid admin key."
        },
        403
      )
    };

  }

  return {
    ok: true
  };

}


// ============================================================
// CALCULATOR
// ============================================================


// ============================================================
// ESTIMATE HMR & KWH FROM FUEL CONSUMED (GCU FAULT MODE)
// ============================================================

async function estimateFromFuel(request, env) {
  try {
    const body = await request.json();
    
    const model = String(body.model || "").trim();
    const previousHmr = Number(body.previous_hmr);
    const previousKwh = Number(body.previous_kwh);
    const previousBalance = Number(body.previous_balance);
    const currentBalanceBeforeFilling = Number(body.current_balance_before_filling);

    if (!CHARTS[model]) {
      return json({ success: false, error: "Invalid generator model." }, 400);
    }

    if (!Number.isFinite(previousHmr) || !Number.isFinite(previousKwh) || !Number.isFinite(previousBalance) || !Number.isFinite(currentBalanceBeforeFilling)) {
      return json({ success: false, error: "All fields must be valid numbers." }, 400);
    }

    // 1. Calculate total fuel consumed (Previous - Current)
    const totalFuelConsumed = previousBalance - currentBalanceBeforeFilling;

    if (totalFuelConsumed <= 0) {
      return json({ success: false, error: "Current balance is higher than previous balance. Fuel consumed must be positive." }, 400);
    }

    // 2. Pick a mid-point row from the chart to get standard L (L/hr) and X (kWh/hr)
    const chart = CHARTS[model];
    const midRow = chart.rows[Math.floor(chart.rows.length / 2)];
    const estimatedL = midRow[2]; 
    const estimatedX = (midRow[0] + midRow[1]) / 2; 

    // 3. Calculate Estimated HMR (Hours Run)
    const estimatedHmrDiff = totalFuelConsumed / estimatedL;
    const estimatedCurrentHmr = previousHmr + estimatedHmrDiff;

    // 4. Calculate Estimated kWh
    const estimatedKwhDiff = estimatedHmrDiff * estimatedX;
    const estimatedCurrentKwh = previousKwh + estimatedKwhDiff;

    return json({
      success: true,
      data: {
        total_fuel_consumed: Number(totalFuelConsumed.toFixed(2)),
        estimated_current_hmr: Number(estimatedCurrentHmr.toFixed(2)),
        estimated_current_kwh: Number(estimatedCurrentKwh.toFixed(2)),
      }
    });

  } catch (error) {
    console.error("estimateFromFuel error:", error);
    return json({ success: false, error: error?.message || "Unable to estimate data." }, 500);
  }
}

async function calculate(request, env) {

  try {

    const body =
      await request.json();

    const model =
      String(body.model || "").trim();

    if (!model) {

      return json(
        {
          success: false,
          error: "Generator model is required."
        },
        400
      );

    }

    if (!CHARTS[model]) {

      return json(
        {
          success: false,
          error: "Invalid generator model."
        },
        400
      );

    }


    const A =
      number(body.current_hmr, "Current HMR");

    const B =
      number(body.current_kwh, "Current kWh");

    const C =
      number(body.previous_hmr, "Previous HMR");

    const D =
      number(body.previous_kwh, "Previous kWh");

    const E =
      number(body.previous_balance, "Previous balance");


    // --------------------------------------------------------
    // FORMULA
    // --------------------------------------------------------

    const Z = A - C;

    const Y = B - D;


    if (Z <= 0) {

      return json(
        {
          success: false,
          error: "Current HMR must be greater than previous HMR."
        },
        400
      );

    }


    if (Y < 0) {

      return json(
        {
          success: false,
          error: "Current kWh cannot be lower than previous kWh."
        },
        400
      );

    }


    const X =
      Y / Z;


    // --------------------------------------------------------
    // FIND L FROM CHART
    // --------------------------------------------------------

    const chart =
      CHARTS[model];

    const row =
      chart.rows.find(
        ([lo, hi]) =>
          X >= lo - 1e-10 &&
          X <= hi + 1e-10
      );


    if (!row) {

      return json(
        {
          success: false,
          error:
            `Calculated kWh/HMR value (${X.toFixed(4)}) is outside the ${chart.name} chart range.`
        },
        400
      );

    }


    const L =
      row[2];


    // --------------------------------------------------------
    // REMAINING CALCULATION
    // --------------------------------------------------------

    const S =
      L * Z;

    const T =
      E - S;


    // --------------------------------------------------------
    // RESPONSE
    // --------------------------------------------------------

    return json({

      success: true,

      model,

      model_name: chart.name,

      A,

      B,

      C,

      D,

      E,

      Z,

      Y,

      X,

      L,

      S,

      T,

      chart_range: {
        min: row[0],
        max: row[1]
      }

    });

  } catch (error) {

    console.error(
      "calculate error:",
      error
    );

    return json(
      {
        success: false,
        error:
          error?.message ||
          "Calculation failed."
      },
      400
    );

  }

}


// ============================================================
// GET SITE
// ============================================================

async function getSite(request, env) {

  if (!env.DB) {

    return json(
      {
        success: false,
        error: "D1 database is not configured."
      },
      500
    );

  }


  try {

    const url =
      new URL(request.url);

    const siteId =
      normalizeSiteId(
        url.searchParams.get("site_id") || ""
      );


    if (!siteId) {

      return json(
        {
          success: false,
          error: "Site ID is required."
        },
        400
      );

    }


     const site =
      await env.DB.prepare(`
        SELECT
          id,
          site_id,
          date_of_filling,
          model,
          current_hmr,
          current_kwh,
          current_balance,
          last_updated,
          screenshot_url,
          data_source
        FROM sites
        WHERE LOWER(site_id) = LOWER(?)
        LIMIT 1
      `)
      .bind(siteId)
      .first();


    const profile = await env.DB.prepare(`
      SELECT site_id, site_name, network_type, address, latitude, longitude,
             landowner_name, landowner_phone, battery_json, rectifier_json,
             smps_json, dg_json, solar_json, is_active, created_at, updated_at
      FROM site_profiles WHERE LOWER(site_id) = LOWER(?) LIMIT 1
    `).bind(siteId).first();

    if (!site && !profile) {
      return json({ success: false, error: "Site not found." }, 404);
    }

    // Deactivating a telecom profile must not disable the legacy DG fuel
    // calculator when a matching legacy fuel record still exists. Hide only
    // the inactive profile; preserve the old fuel record and its workflows.
    const activeProfile = profile && Number(profile.is_active) === 1 ? profile : null;
    if (!site && profile && !activeProfile) {
      return json({ success: false, error: "This site is currently inactive." }, 404);
    }

    const parsedProfile = activeProfile ? {
      ...profile,
      battery: safeJsonObject(profile.battery_json),
      rectifier: safeJsonObject(profile.rectifier_json),
      smps: safeJsonObject(profile.smps_json),
      dg: safeJsonObject(profile.dg_json),
      solar: safeJsonObject(profile.solar_json)
    } : null;

    return json({ success: true, site, profile: parsedProfile });


  } catch (error) {

    console.error(
      "getSite error:",
      error
    );

    return json(
      {
        success: false,
        error:
          error?.message ||
          "Unable to load site."
      },
      500
    );

  }

}


// ============================================================
// ADMIN DIRECT SAVE
// Kept only for compatibility.
// PUBLIC USERS CANNOT USE THIS.
// ============================================================

async function saveCalculatorSite(request, env) {

  const auth =
    checkAdminKey(request, env);

  if (!auth.ok) {
    return auth.response;
  }


  if (!env.DB) {

    return json(
      {
        success: false,
        error: "D1 database is not configured."
      },
      500
    );

  }


  try {

    const body =
      await request.json();


    const siteId =
      normalizeSiteId(body.site_id);

    const dateOfFilling =
      String(
        body.date_of_filling || ""
      ).trim();

    const model =
      String(
        body.model || ""
      ).trim();

    const currentHmr =
      number(
        body.current_hmr,
        "Current HMR"
      );

    const currentKwh =
      number(
        body.current_kwh,
        "Current kWh"
      );

    const currentBalance =
      number(
        body.current_balance,
        "Current balance"
      );


    if (!siteId) {

      return json(
        {
          success: false,
          error: "Site ID is required."
        },
        400
      );

    }


    if (!CHARTS[model]) {

      return json(
        {
          success: false,
          error: "Invalid generator model."
        },
        400
      );

    }


    const now =
      new Date().toISOString();


    const existingSite =
      await env.DB.prepare(`
        SELECT id
        FROM sites
        WHERE LOWER(site_id) = LOWER(?)
        LIMIT 1
      `)
      .bind(siteId)
      .first();


    const statements = [];


    if (existingSite) {

      statements.push(
        env.DB.prepare(`
                    UPDATE sites
          SET
            date_of_filling = ?,
            model = ?,
            current_hmr = ?,
            current_kwh = ?,
            current_balance = ?,
            last_updated = ?,
            data_source = ?
          WHERE site_id = ?
        `)
        .bind(
          dateOfFilling,
          model,
          currentHmr,
          currentKwh,
          currentBalance,
          now,
          "admin",
          siteId
        )
      );

    } else {

      statements.push(
        env.DB.prepare(`
          INSERT INTO sites (
            site_id,
            date_of_filling,
            model,
            current_hmr,
            current_kwh,
            current_balance,
            last_updated,
            screenshot_url,
            data_source
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .bind(
          siteId,
          dateOfFilling,
          model,
          currentHmr,
          currentKwh,
          currentBalance,
          now,
          null,
          "admin"
        )
      );

    }


    statements.push(
      env.DB.prepare(`
        INSERT INTO readings (
          site_id,
          hmr,
          kwh,
          balance,
          reading_date,
          source
        )
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .bind(
        siteId,
        currentHmr,
        currentKwh,
        currentBalance,
        now,
        "admin"
      )
    );


    await env.DB.batch(
      statements
    );


    return json({
      success: true,
      message: "Site saved successfully."
    });


  } catch (error) {

    console.error(
      "saveCalculatorSite error:",
      error
    );

    return json(
      {
        success: false,
        error:
          error?.message ||
          "Unable to save site."
      },
      500
    );

  }

}


// ============================================================
// CREATE SAVE REQUEST
// PUBLIC USER CAN USE THIS.
// IT DOES NOT UPDATE sites.
// ============================================================


async function createSaveRequest(request, env) {
  try {
    if (!env.DB) {
      return json({
        success: false,
        error: "D1 database is not configured."
      }, 500);
    }

    const body = await request.json();

    const siteId = normalizeSiteId(body.site_id);
    const dateOfFilling = String(body.date_of_filling || "").trim();
    const model = String(body.model || "").trim();

    // Read and validate the missing variables
    const currentHmr = number(body.current_hmr, "Current HMR");
    const currentKwh = number(body.current_kwh, "Current kWh");
    const currentBalance = number(body.current_balance, "Current balance");

    if (!siteId) {
      return json({
        success: false,
        error: "Site ID is required."
      }, 400);
    }

    if (!CHARTS[model]) {
      return json({
        success: false,
        error: "Invalid generator model."
      }, 400);
    }

    if (!dateOfFilling) {
      return json({
        success: false,
        error: "Date of filling is required."
      }, 400);
    }

    const now = new Date().toISOString();

    await env.DB.prepare(`
      INSERT INTO save_requests
      (site_id, site_name, date_of_filling, model,
       current_hmr, current_kwh, current_balance,
       requested_at, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .bind(
      siteId,
      siteId,
      dateOfFilling,
      model,
      currentHmr,
      currentKwh,
      currentBalance,
      now,
      "pending"
    )
    .run();

    return json({
      success: true,
      message: "Save request sent to admin for approval."
    });

  } catch (error) {
    console.error("createSaveRequest error:", error);

    return json({
      success: false,
      error: error?.message || "Unable to create save request."
    }, 500);
  }
}



// ============================================================
// GET PENDING SAVE REQUESTS
// ADMIN ONLY
// ============================================================



async function getSaveRequests(request, env) {
  // 1. Verify admin key first
  const auth = checkAdminKey(request, env);

  if (!auth.ok) {
    return auth.response;
  }

  // 2. Check database
  if (!env.DB) {
    return json({
      success: false,
      error: "D1 database is not configured."
    }, 500);
  }

  try {
    // 3. Calculate 24 hours ago
    const twentyFourHoursAgo =
      new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    // 4. Fetch pending requests
    const result = await env.DB.prepare(`
      SELECT
        id,
        site_id,
        site_name,
        date_of_filling,
        model,
        current_hmr,
        current_kwh,
        current_balance,
        requested_at,
        status
      FROM save_requests
      WHERE status = 'pending'
        AND requested_at >= ?
      ORDER BY requested_at DESC
    `)
      .bind(twentyFourHoursAgo)
      .all();

    return json({
      success: true,
      requests: result.results || []
    });

  } catch (error) {
    console.error("getSaveRequests error:", error);

    return json({
      success: false,
      error: error?.message || "Unable to load save requests."
    }, 500);
  }
}

// ============================================================
// APPROVE / REJECT SAVE REQUEST
// ADMIN ONLY
// ============================================================

async function reviewSaveRequest(request, env) {
     
    

  const auth =
    checkAdminKey(request, env);

  if (!auth.ok) {
    return auth.response;
  }


  if (!env.DB) {

    return json(
      {
        success: false,
        error: "D1 database is not configured."
      },
      500
    );

  }


  try {

    const body =
      await request.json();


    const id =
      Number(body.id);

    const action =
      String(body.action || "")
        .toLowerCase()
        .trim();


    if (
      !Number.isInteger(id) ||
      id <= 0
    ) {

      return json(
        {
          success: false,
          error: "Invalid request ID."
        },
        400
      );

    }


    if (
      action !== "approve" &&
      action !== "reject"
    ) {

      return json(
        {
          success: false,
          error:
            "Action must be approve or reject."
        },
        400
      );

    }


   
const requestResult = await env.DB.prepare(`
  SELECT
    id,
    site_id,
    site_name,
    date_of_filling,
    model,
    current_hmr,
    current_kwh,
    current_balance,
    status
  FROM save_requests
  WHERE id = ?
  LIMIT 1
`)
.bind(id)
.first();



    if (!requestResult) {

      return json(
        {
          success: false,
          error:
            "Save request not found."
        },
        404
      );

    }


    if (
      requestResult.status !== "pending"
    ) {

      return json(
        {
          success: false,
          error:
            "This request has already been reviewed."
        },
        409
      );

    }


    // --------------------------------------------------------
    // REJECT
    // --------------------------------------------------------

    if (action === "reject") {

      const reviewedAt =
        new Date().toISOString();


      const result =
        await env.DB.prepare(`
          UPDATE save_requests
          SET
            status = 'rejected',
            reviewed_at = ?,
            reviewed_by = ?
          WHERE id = ?
            AND status = 'pending'
        `)
        .bind(
          reviewedAt,
          "admin",
          id
        )
        .run();


            if (
        !result.meta ||
        result.meta.changes !== 1
      ) {

        return json(
          {
            success: false,
            error:
              "Request could not be rejected."
          },
          409
        );

      }


      return json({
        success: true,
        message:
          "Save request rejected."
      });

    }


    // --------------------------------------------------------
    // APPROVE
    // --------------------------------------------------------

    const siteId =
      String(
        requestResult.site_id || ""
      ).trim();

    const model =
      String(
        requestResult.model || ""
      ).trim();

    const currentHmr =
      Number(
        requestResult.current_hmr
      );

    const currentKwh =
      Number(
        requestResult.current_kwh
      );

    const currentBalance =
      Number(
        requestResult.current_balance
      );


    if (
  !siteId ||
  !CHARTS[model] ||
  !Number.isFinite(currentHmr) ||
  !Number.isFinite(currentKwh) ||
  !Number.isFinite(currentBalance)
) {
  return json({
    success: false,
    error: "Save request contains invalid data.",
    debug: {
      site_id: requestResult.site_id,
      model: requestResult.model,
      valid_model: !!CHARTS[model],
      current_hmr: requestResult.current_hmr,
      current_kwh: requestResult.current_kwh,
      current_balance: requestResult.current_balance
    }
  }, 400);
}


    const now =
      new Date().toISOString();


        const existingSite =
      await env.DB.prepare(`
        SELECT
          date_of_filling
        FROM sites
        WHERE site_id = ?
        LIMIT 1
      `)
      .bind(siteId)
      .first();


    const dateOfFilling =
      existingSite?.date_of_filling ||
      "";

    const statements = [];


    // --------------------------------------------------------
    // UPDATE EXISTING SITE
    // --------------------------------------------------------

    if (existingSite) {

      statements.push(
               env.DB.prepare(`
          UPDATE sites
          SET
            date_of_filling = ?,
            model = ?,
            current_hmr = ?,
            current_kwh = ?,
            current_balance = ?,
            last_updated = ?,
            data_source = ?
          WHERE site_id = ?
        `)
        .bind(
          dateOfFilling,
          model,
          currentHmr,
          currentKwh,
          currentBalance,
          now,
          "calculator-approved",
          siteId
        )
      );

    }

    // --------------------------------------------------------
    // CREATE NEW SITE
    // --------------------------------------------------------

    else {

      statements.push(
                env.DB.prepare(`
          INSERT INTO sites (
            site_id,
            date_of_filling,
            model,
            current_hmr,
            current_kwh,
            current_balance,
            last_updated,
            screenshot_url,
            data_source
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .bind(
          siteId,
          dateOfFilling,
          model,
          currentHmr,
          currentKwh,
          currentBalance,
          now,
          null,
          "manual"
        )
      );

    }


    // --------------------------------------------------------
    // SAVE READING HISTORY
    // --------------------------------------------------------

    statements.push(
      env.DB.prepare(`
        INSERT INTO readings (
          site_id,
          hmr,
          kwh,
          balance,
          reading_date,
          source
        )
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .bind(
        siteId,
        currentHmr,
        currentKwh,
        currentBalance,
        now,
        "manual"
      )
    );


       // --------------------------------------------------------
    // EXECUTE DATABASE CHANGES
    // --------------------------------------------------------

    await env.DB.batch(
      statements
    );

    // --------------------------------------------------------
    // DELETE THE REQUEST SO IT VANISHES FROM THE PORTAL
    // --------------------------------------------------------
    await env.DB.prepare(`
      DELETE FROM save_requests
      WHERE id = ?
    `).bind(id).run();

     return json({
      success: true,
      message: "Site updated successfully and request removed."
    });

  } catch (error) {
    console.error("reviewSaveRequest error:", error);
    return json({ success: false, error: error?.message || "Unable to review request." }, 500);
  }
}

// ============================================================
// EXTRACT DATA FROM SCREENSHOT USING LLAMA VISION
// ============================================================

async function extractImage(request, env) {

  const auth =
    checkAdminKey(request, env);

  if (!auth.ok) {
    return auth.response;
  }


  if (!env.AI) {

    return json(
      {
        success: false,
        error:
          "Workers AI is not configured."
      },
      500
    );

  }


  try {

    if (
      request.method !== "POST"
    ) {

      return json(
        {
          success: false,
          error: "POST required."
        },
        405
      );

    }


    const contentType =
      request.headers.get("content-type") || "";


    if (
      !contentType.includes(
        "multipart/form-data"
      )
    ) {

      return json(
        {
          success: false,
          error:
            "Multipart form-data image is required."
        },
        400
      );

    }


    const form =
      await request.formData();


    const file =
      form.get("image") ||
      form.get("file");


    if (
      !(file instanceof File)
    ) {

      return json(
        {
          success: false,
          error: "Image file is required."
        },
        400
      );

    }


    const MAX_SIZE =
      10 * 1024 * 1024;


    if (
      file.size > MAX_SIZE
    ) {

      return json(
        {
          success: false,
          error:
            "Image is too large. Maximum size is 10 MB."
        },
        400
      );

    }


    const buffer =
      await file.arrayBuffer();


    const bytes =
      new Uint8Array(buffer);


    let binary = "";


    const CHUNK_SIZE =
      0x8000;


    for (
      let i = 0;
      i < bytes.length;
      i += CHUNK_SIZE
    ) {

      binary += String.fromCharCode(
        ...bytes.subarray(
          i,
          i + CHUNK_SIZE
        )
      );

    }


    const base64 =
      btoa(binary);


    const mime =
      file.type ||
      "image/jpeg";


       const imageData =
      `data:${mime};base64,${base64}`;


    // ============================================================
    // STEP 1: OCR PROMPT & AI CALL (Restored)
    // ============================================================
    const prompt = `
Transcribe all text from this image exactly as it appears. 
Do not summarize. Do not format as JSON. Just output the raw text lines.
`;

    const aiResult = await env.AI.run(
      "@cf/meta/llama-3.2-11b-vision-instruct",
      {
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: imageData } }
            ]
          }
        ]
      }
    );

    // ============================================================
    // STEP 2: DETERMINISTIC REGEX EXTRACTION (Guarantees valid JSON)
    // ============================================================
    let rawText = "";
    
    if (typeof aiResult === "string") {
      rawText = aiResult;
    } else {
      rawText = aiResult?.response || aiResult?.result?.response || JSON.stringify(aiResult);
    }

    // Clean up any accidental markdown the AI might add
    rawText = String(rawText).replace(/```[a-z]*\n?/gi, "").trim();

    function cleanNumber(value) {
      if (!value) return null;
      const cleaned = String(value).replace(/,/g, "").replace(/[^\d.-]/g, "");
      return cleaned ? Number(cleaned) : null;
    }

    let site_id = "";
    let current_hmr = null;
    let current_kwh = null;
    let previous_balance = null;
    let fuel_filled = null;
    let current_balance = null;

    // Split text into lines and process line-by-line
    const lines = rawText.split('\n').map(l => l.trim()).filter(l => l.length > 0);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // 1. Extract Site ID (e.g., I-OR-HRCD-ENB-9021)
      const siteMatch = line.match(/(I-OR-[A-Z0-9]+-ENB-\d+)/i);
      if (siteMatch) {
        site_id = normalizeSiteId(siteMatch[1]);
      }

      // 2. Extract Step 2 Meter Readings (e.g., 144.1 kWh,47 hrs,13 min,13Ltr)
      const meterMatch = line.match(/([\d,.]+)\s*kWh.*?([\d,.]+)\s*hrs.*?(\d+)\s*Ltr/i);
      if (meterMatch) {
        current_kwh = cleanNumber(meterMatch[1]);
        current_hmr = cleanNumber(meterMatch[2]);
        previous_balance = cleanNumber(meterMatch[3]);
      }

      // 3. Extract Step 3 Fill Diesel (e.g., 100 Ltr)
      if (line.match(/^\d+\s*Ltr$/i) && i > 0 && lines[i-1].includes("Fill Diesel")) {
        fuel_filled = cleanNumber(line.match(/\d+/)[0]);
      }

      // 4. Extract Step 4 Meter Readings (e.g., 113 Ltr)
      if (line.match(/^\d+\s*Ltr$/i) && i > 0 && lines[i-1].includes("Take Meter Readings") && fuel_filled !== null) {
        current_balance = cleanNumber(line.match(/\d+/)[0]);
      }
    }

    // Fallback: If line-by-line failed, try a global regex search
    if (!current_kwh) {
       const globalMeter = rawText.match(/([\d,.]+)\s*kWh.*?([\d,.]+)\s*hrs.*?(\d+)\s*Ltr/i);
       if (globalMeter) {
          current_kwh = cleanNumber(globalMeter[1]);
          current_hmr = cleanNumber(globalMeter[2]);
          previous_balance = cleanNumber(globalMeter[3]);
       }
    }

    // Return the exact same JSON structure that admin.js expects
    return json({
      success: true,
      data: {
        site_id,
        model: "", // Model isn't in the screenshot, so we leave it blank
        current_hmr,
        current_kwh,
        previous_balance,
        fuel_filled,
        current_balance
      }
    });
  } catch (error) {

    console.error(
      "extractImage error:",
      error
    );

    return json(
      {
        success: false,
        error:
          error?.message ||
          "Unable to extract screenshot data."
      },
      500
    );

  }

}

// ============================================================
// ADMIN UPDATE SITE
// ============================================================

async function updateSite(request, env) {

  const auth =
    checkAdminKey(request, env);

  if (!auth.ok) {
    return auth.response;
  }

  if (!env.DB) {
    return json(
      {
        success: false,
        error: "Database is not configured."
      },
      500
    );
  }

  try {

    if (request.method !== "POST") {
      return json(
        {
          success: false,
          error: "POST required."
        },
        405
      );
    }

        const body =
      await request.json();

    const siteId =
      normalizeSiteId(body.site_id);

    const dateOfFilling =
      String(body.date_of_filling || "").trim();

    const model =
      String(body.model || "").trim();

    const currentHmr =
      Number(body.current_hmr);

    const currentKwh =
      Number(body.current_kwh);

    const currentBalance =
      Number(body.current_balance);

    if (!siteId) {
      return json(
        {
          success: false,
          error: "Site ID is required."
        },
        400
      );
    }

    if (!model) {
      return json(
        {
          success: false,
          error: "Generator model is required."
        },
        400
      );
    }

    if (
      !Number.isFinite(currentHmr) ||
      !Number.isFinite(currentKwh) ||
      !Number.isFinite(currentBalance)
    ) {
      return json(
        {
          success: false,
          error:
            "HMR, kWh and balance must be valid numbers."
        },
        400
      );
    }

    const now =
      new Date().toISOString();

        const existing =
      await env.DB.prepare(`
        SELECT id, site_id
        FROM sites
        WHERE LOWER(site_id) = LOWER(?)
        LIMIT 1
      `)
      .bind(siteId)
      .first();


    /* Use the canonical (stored) site_id for all downstream inserts.
       This preserves whatever case the site already has in the DB,
       so foreign keys on the readings table match correctly. */
    const canonicalSiteId =
      existing ? existing.site_id : siteId;
    const statements = [];

    if (existing) {

      statements.push(
        env.DB.prepare(`
          UPDATE sites
          SET
            date_of_filling = ?,
            model = ?,
            current_hmr = ?,
            current_kwh = ?,
            current_balance = ?,
            last_updated = ?,
            data_source = 'admin'
          WHERE id = ?
        `)
        .bind(
          dateOfFilling,
          model,
          currentHmr,
          currentKwh,
          currentBalance,
          now,
          existing.id
        )
      );

    } else {

      statements.push(
        env.DB.prepare(`
          INSERT INTO sites (
            site_id,
            date_of_filling,
            model,
            current_hmr,
            current_kwh,
            current_balance,
            last_updated,
            data_source
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, 'admin')
        `)
        .bind(
          siteId,
          dateOfFilling,
          model,
          currentHmr,
          currentKwh,
          currentBalance,
          now
        )
      );
    }

       statements.push(
      env.DB.prepare(`
        INSERT INTO readings (
          site_id,
          hmr,
          kwh,
          balance,
          reading_date,
          source
        )
        VALUES (?, ?, ?, ?, ?, 'admin')
      `)
      .bind(
        canonicalSiteId,
        currentHmr,
        currentKwh,
        currentBalance,
        now
      )
    );

    await env.DB.batch(statements);

    return json({
      success: true,
      message: "Site updated successfully."
    });

  } catch (error) {

    console.error(
      "updateSite error:",
      error
    );

    return json(
      {
        success: false,
        error:
          error?.message ||
          "Unable to update site."
      },
      500
    );

  }

}



// ============================================================
// AGREE / ACTIVATE LLAMA
// ============================================================

async function agreeLlama(request, env) {

  const auth =
    checkAdminKey(request, env);

  if (!auth.ok) {
    return auth.response;
  }

  try {

    const response =
      await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/ai/models/accept`,
        {
          method: "POST",

          headers: {
            "Content-Type":
              "application/json",

            "Authorization":
              `Bearer ${env.CLOUDFLARE_API_TOKEN}`
          },

          body: JSON.stringify({
            model:
              "@cf/meta/llama-3.2-11b-vision-instruct"
          })
        }
      );

    const data =
      await response.json();

    if (!response.ok) {

      return json(
        {
          success: false,

          error:
            data?.errors?.[0]?.message ||
            "Unable to activate Llama AI.",

          cloudflare:
            data
        },
        response.status
      );
    }

    return json({
      success: true,

      message:
        "Llama AI activated successfully.",

      cloudflare:
        data
    });

  } catch (error) {

    console.error(
      "agreeLlama error:",
      error
    );

    return json(
      {
        success: false,

        error:
          error?.message ||
          "Unable to activate Llama AI."
      },
      500
    );
  }
}

// ============================================================
// DEBUG CONFIGURATION
// ADMIN ONLY
// ============================================================

async function debugConfig(request, env) {

  const auth =
    checkAdminKey(request, env);

  if (!auth.ok) {
    return auth.response;
  }


  return json({

    success: true,

    db:
      !!env.DB,

    ai:
      !!env.AI,

    assets:
      !!env.ASSETS,

    admin_key:
      !!String(
        env.ADMIN_KEY || ""
      ).trim(),

    cloudflare_api_token:
      !!String(
        env.CLOUDFLARE_API_TOKEN || ""
      ).trim(),

    charts:
      Object.keys(CHARTS),

    routes: [
      "POST /api/calculate",
      "GET /api/site",
      "POST /api/save-request",
      "GET /api/admin/save-requests",
      "POST /api/admin/save-request/review",
      "POST /api/admin/update-site",
      "POST /api/admin/extract-image",
      "POST /api/admin/agree-llama",
      "POST /api/save-site",
      "GET /api/debug",
      "GET/POST /api/admin/site-profiles",
      "POST /api/admin/site-profiles/status",
      "POST /api/site-change-request",
      "GET /api/admin/site-change-requests",
      "POST /api/admin/site-change-review",
      "GET /api/admin/site-change-history"
    ]

  });

}


// ============================================================
// TELECOM SITE MANAGEMENT (ADDITIVE API)
// ============================================================

const PROFILE_FIELDS = new Set([
  "site_name", "network_type", "address", "latitude", "longitude",
  "landowner_name", "landowner_phone", "battery", "rectifier", "smps", "dg", "solar"
]);
const JSON_PROFILE_FIELDS = new Set(["battery", "rectifier", "smps", "dg", "solar"]);

function safeJsonObject(value) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch (_) { return null; }
}

function cleanText(value, max = 240) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (text.length > max) throw new Error(`Text must be ${max} characters or fewer.`);
  return text || null;
}

// Validate equipment on the server as well as in the browser. This also
// protects CSV imports and employee correction requests from malformed data.
const EQUIPMENT_KEYS = {
  battery: new Set(["make", "model", "voltage", "capacity_ah", "quantity", "site_load", "usable_discharge_percent", "efficiency_percent"]),
  rectifier: new Set(["make", "model", "capacity_kw", "quantity"]),
  smps: new Set(["make", "model", "capacity_kw"]),
  dg: new Set(["make", "kva", "gcu_make"]),
  solar: new Set(["mppt_type", "mppt_make", "mppt_model", "mppt_capacity_kw", "mppt_quantity", "panel_wattage", "panel_count"])
};
const EQUIPMENT_INTEGER_KEYS = new Set(["quantity", "mppt_quantity", "panel_count"]);
function validateEquipment(group, value) {
  if (value == null) return null;
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${group} must be an object or null.`);
  const out = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!EQUIPMENT_KEYS[group].has(key)) throw new Error(`Unknown ${group} field: ${key}.`);
    if (["make", "model", "gcu_make", "mppt_type", "mppt_make", "mppt_model"].includes(key)) {
      out[key] = cleanText(raw, 120);
      continue;
    }
    if (raw === "" || raw === null) continue;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) throw new Error(`${group}.${key} must be a non-negative number.`);
    if (EQUIPMENT_INTEGER_KEYS.has(key) && !Number.isInteger(n)) throw new Error(`${group}.${key} must be a whole number.`);
    if (["usable_discharge_percent", "efficiency_percent"].includes(key) && n > 100) throw new Error(`${group}.${key} cannot exceed 100.`);
    out[key] = n;
  }
  return Object.keys(out).length ? out : null;
}

function validateProfileFieldValue(field, value) {
  if (!PROFILE_FIELDS.has(field)) throw new Error(`Field is not allowed: ${field}.`);
  if (JSON_PROFILE_FIELDS.has(field)) return validateEquipment(field, value);
  if (field === "site_name") {
    if (typeof value !== "string") throw new Error("Site name must be text.");
    const result = cleanText(value, 160);
    if (!result) throw new Error("Site name cannot be empty.");
    return result;
  }
  if (field === "network_type") {
    if (typeof value !== "string") throw new Error("Network type must be text.");
    const result = String(value ?? "").trim().toUpperCase();
    if (!["4G", "5G", "BOTH"].includes(result)) throw new Error("Network type must be 4G, 5G or BOTH.");
    return result;
  }
  if (field === "latitude" || field === "longitude") {
    if (value === null || value === "") return null;
    const result = Number(value);
    const min = field === "latitude" ? -90 : -180;
    const max = field === "latitude" ? 90 : 180;
    if (!Number.isFinite(result) || result < min || result > max) throw new Error(`${field} must be between ${min} and ${max}.`);
    return result;
  }
  if (value === null || value === "") return null;
  if (typeof value !== "string") throw new Error(`${field} must be text.`);
  const limits = { address: 1000, landowner_name: 160, landowner_phone: 40 };
  return cleanText(value, limits[field] || 240);
}

function validateProfilePayload(body) {
  const siteId = normalizeSiteId(body.site_id);
  if (!siteId || siteId.length > 80) throw new Error("A valid Site ID is required (maximum 80 characters).");
  const siteName = cleanText(body.site_name, 160);
  if (!siteName) throw new Error("Site name is required.");
  const network = String(body.network_type || "").toUpperCase();
  if (!["4G", "5G", "BOTH"].includes(network)) throw new Error("Network type must be 4G, 5G or BOTH.");
  const out = {
    site_id: siteId, site_name: siteName, network_type: network,
    address: cleanText(body.address, 1000),
    latitude: body.latitude === "" || body.latitude == null ? null : Number(body.latitude),
    longitude: body.longitude === "" || body.longitude == null ? null : Number(body.longitude),
    landowner_name: cleanText(body.landowner_name, 160),
    landowner_phone: cleanText(body.landowner_phone, 40)
  };
  if (out.latitude !== null && (!Number.isFinite(out.latitude) || out.latitude < -90 || out.latitude > 90)) throw new Error("Latitude must be between -90 and 90.");
  if (out.longitude !== null && (!Number.isFinite(out.longitude) || out.longitude < -180 || out.longitude > 180)) throw new Error("Longitude must be between -180 and 180.");
  for (const field of JSON_PROFILE_FIELDS) out[field] = validateEquipment(field, body[field] == null || body[field] === "" ? null : body[field]);
  if (out.smps?.make && (!out.rectifier?.make || out.smps.make.toLowerCase() !== out.rectifier.make.toLowerCase())) {
    throw new Error("SMPS make must match the rectifier make. Enter the rectifier make first.");
  }
  return out;
}

function adminOrResponse(request, env) {
  const auth = checkAdminKey(request, env);
  return auth.ok ? null : auth.response;
}

async function listSiteProfiles(request, env) {
  const denied = adminOrResponse(request, env); if (denied) return denied;
  const url = new URL(request.url);
  const q = String(url.searchParams.get("q") || "").trim().slice(0, 160);
  try {
    const rows = q
      ? await env.DB.prepare(`SELECT site_id,site_name,network_type,address,latitude,longitude,landowner_name,landowner_phone,battery_json,rectifier_json,smps_json,dg_json,solar_json,is_active,created_at,updated_at FROM site_profiles WHERE site_id LIKE ? OR site_name LIKE ? ORDER BY site_name COLLATE NOCASE LIMIT 500`).bind(`%${q}%`,`%${q}%`).all()
      : await env.DB.prepare(`SELECT site_id,site_name,network_type,address,latitude,longitude,landowner_name,landowner_phone,battery_json,rectifier_json,smps_json,dg_json,solar_json,is_active,created_at,updated_at FROM site_profiles ORDER BY site_name COLLATE NOCASE LIMIT 500`).all();
    const sites = (rows.results || []).map(row => ({
      ...row, battery: safeJsonObject(row.battery_json), rectifier: safeJsonObject(row.rectifier_json),
      smps: safeJsonObject(row.smps_json), dg: safeJsonObject(row.dg_json), solar: safeJsonObject(row.solar_json)
    }));
    return json({ success: true, sites });
  } catch (error) { return json({ success:false, error:error.message || "Unable to list sites." },500); }
}

async function saveSiteProfile(request, env) {
  const denied = adminOrResponse(request, env); if (denied) return denied;
  try {
    const body = await request.json();
    const data = validateProfilePayload(body);
    const now = new Date().toISOString();
    const admin = "admin";
    await env.DB.prepare(`INSERT INTO site_profiles
      (site_id,site_name,network_type,address,latitude,longitude,landowner_name,landowner_phone,battery_json,rectifier_json,smps_json,dg_json,solar_json,is_active,created_at,updated_at,created_by,updated_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?,?)
      ON CONFLICT(site_id) DO UPDATE SET site_name=excluded.site_name,network_type=excluded.network_type,address=excluded.address,latitude=excluded.latitude,longitude=excluded.longitude,landowner_name=excluded.landowner_name,landowner_phone=excluded.landowner_phone,battery_json=excluded.battery_json,rectifier_json=excluded.rectifier_json,smps_json=excluded.smps_json,dg_json=excluded.dg_json,solar_json=excluded.solar_json,updated_at=excluded.updated_at,updated_by=excluded.updated_by`)
      .bind(data.site_id,data.site_name,data.network_type,data.address,data.latitude,data.longitude,data.landowner_name,data.landowner_phone,
        data.battery ? JSON.stringify(data.battery) : null,data.rectifier ? JSON.stringify(data.rectifier) : null,
        data.smps ? JSON.stringify(data.smps) : null,data.dg ? JSON.stringify(data.dg) : null,data.solar ? JSON.stringify(data.solar) : null,
        now,now,admin,admin).run();
    return json({ success:true, site_id:data.site_id, message:"Site profile saved." });
  } catch (error) { return json({ success:false,error:error.message || "Unable to save site profile." },400); }
}

async function setSiteActive(request, env) {
  const denied = adminOrResponse(request, env); if (denied) return denied;
  try {
    const body = await request.json(); const siteId = normalizeSiteId(body.site_id);
    if (!siteId || ![0,1,false,true].includes(body.is_active)) throw new Error("Site ID and active status are required.");
    const result = await env.DB.prepare(`UPDATE site_profiles SET is_active=?,updated_at=?,updated_by='admin' WHERE site_id=?`).bind(body.is_active ? 1 : 0,new Date().toISOString(),siteId).run();
    if (!result.meta?.changes) return json({success:false,error:"Site profile not found."},404);
    return json({success:true,message:body.is_active ? "Site activated." : "Site deactivated."});
  } catch(error) { return json({success:false,error:error.message || "Unable to update site."},400); }
}

async function submitSiteChangeRequest(request, env) {
  try {
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > 64 * 1024) return json({success:false,error:"Correction request is too large."},413);
    const body = await request.json();
    const siteId = normalizeSiteId(body.site_id);
    if (!siteId) throw new Error("Site ID is required.");
    const profile = await env.DB.prepare(`SELECT * FROM site_profiles WHERE LOWER(site_id)=LOWER(?) AND is_active=1`).bind(siteId).first();
    if (!profile) return json({success:false,error:"Active site not found."},404);
    const changes = body.changes;
    if (!Array.isArray(changes) || changes.length < 1 || changes.length > 30) throw new Error("Submit between 1 and 30 proposed changes.");
    const seen = new Set();
    const normalized = [];
    for (const item of changes) {
      const field = String(item?.field_path || "");
      if (!PROFILE_FIELDS.has(field)) throw new Error(`Field is not allowed: ${field}`);
      if (seen.has(field)) throw new Error(`Duplicate field: ${field}`);
      seen.add(field);
      if (!Object.prototype.hasOwnProperty.call(item, "value")) throw new Error(`A value is required for ${field}.`);
      const value = validateProfileFieldValue(field, item.value);
      const column = JSON_PROFILE_FIELDS.has(field) ? `${field}_json` : field;
      const oldRaw = profile[column];
      const oldValue = JSON_PROFILE_FIELDS.has(field) ? safeJsonObject(oldRaw) : oldRaw;
      normalized.push({field, oldValue, value: JSON_PROFILE_FIELDS.has(field) && value !== null ? value : value});
    }
    const submitterName = cleanText(body.employee_name,120);
    const submitterId = cleanText(body.employee_id,80);
    const note = cleanText(body.note,1000);
    const created = await env.DB.prepare(`INSERT INTO site_change_requests(site_id,employee_name,employee_id,note) VALUES(?,?,?,?)`).bind(siteId,submitterName,submitterId,note).run();
    const requestId = created.meta?.last_row_id;
    if (!requestId) throw new Error("Could not create change request.");
    const statements = normalized.map(item => env.DB.prepare(`INSERT INTO site_change_request_fields(request_id,field_path,old_value_json,proposed_value_json) VALUES(?,?,?,?)`).bind(requestId,item.field,JSON.stringify(item.oldValue),JSON.stringify(item.value)));
    await env.DB.batch(statements);
    return json({success:true,request_id:requestId,message:"Your correction request has been submitted for admin review."},201);
  } catch(error) { return json({success:false,error:error.message || "Unable to submit correction request."},400); }
}

async function getSiteChangeRequests(request, env) {
  const denied = adminOrResponse(request, env); if (denied) return denied;
  try {
    const rows = await env.DB.prepare(`SELECT r.id,r.site_id,r.employee_name,r.employee_id,r.note,r.status,r.submitted_at,f.id AS field_id,f.field_path,f.old_value_json,f.proposed_value_json,f.status AS field_status,f.reviewed_at,f.reviewed_by,f.rejection_reason,p.site_name FROM site_change_requests r JOIN site_change_request_fields f ON f.request_id=r.id LEFT JOIN site_profiles p ON p.site_id=r.site_id WHERE f.status='pending' ORDER BY r.submitted_at ASC,f.id ASC LIMIT 1000`).all();
    const grouped = new Map();
    for (const row of rows.results || []) {
      if (!grouped.has(row.id)) grouped.set(row.id,{id:row.id,site_id:row.site_id,site_name:row.site_name,employee_name:row.employee_name,employee_id:row.employee_id,note:row.note,status:row.status,submitted_at:row.submitted_at,fields:[]});
      const target=grouped.get(row.id); target.fields.push({...row,old_value:parseJsonValue(row.old_value_json),proposed_value:parseJsonValue(row.proposed_value_json)});
    }
    return json({success:true,requests:[...grouped.values()]});
  } catch(error) { return json({success:false,error:error.message || "Unable to load correction requests."},500); }
}

function parseJsonValue(value) { try { return JSON.parse(value); } catch (_) { return value; } }

async function reviewSiteChangeField(request, env) {
  const denied = adminOrResponse(request, env); if (denied) return denied;
  try {
    const body = await request.json();
    const fieldId = Number(body.field_id);
    const decision = String(body.decision || "").toLowerCase();
    if (!Number.isInteger(fieldId) || fieldId < 1 || !["approve","reject"].includes(decision)) throw new Error("A valid field ID and approve/reject decision are required.");
    const field = await env.DB.prepare(`SELECT f.*,r.site_id,r.employee_name,r.employee_id FROM site_change_request_fields f JOIN site_change_requests r ON r.id=f.request_id WHERE f.id=?`).bind(fieldId).first();
    if (!field || field.status !== "pending") return json({success:false,error:"This field is not pending review."},409);
    const profile = await env.DB.prepare(`SELECT * FROM site_profiles WHERE site_id=? AND is_active=1`).bind(field.site_id).first();
    if (!profile) return json({success:false,error:"Site profile not found or inactive."},404);
    const storedValue = parseJsonValue(field.proposed_value_json);
    const value = validateProfileFieldValue(field.field_path, storedValue);
    const oldValue = parseJsonValue(field.old_value_json);
    // Reject stale proposals: if an admin or another approved correction has
    // changed this field since the employee submitted it, do not overwrite the
    // newer official value with an outdated proposal.
    const profileColumn = JSON_PROFILE_FIELDS.has(field.field_path)
      ? `${field.field_path}_json`
      : field.field_path;
    const currentRaw = JSON_PROFILE_FIELDS.has(field.field_path)
      ? safeJsonObject(profile[profileColumn])
      : profile[profileColumn];
    const currentValue = validateProfileFieldValue(field.field_path, currentRaw);
    const submittedOldValue = validateProfileFieldValue(field.field_path, oldValue);
    if (JSON.stringify(currentValue) !== JSON.stringify(submittedOldValue)) {
      return json({success:false,error:"This field has changed since the correction was submitted. Ask the employee to submit the correction again."},409);
    }
    const now = new Date().toISOString();
    const reviewer = "admin";
    // Use a per-attempt token as the claim identity; timestamps alone can collide
    // when two reviews arrive within the same millisecond.
    const reviewToken = `${reviewer}:${crypto.randomUUID()}`;
    const statements = [];
    const nextStatus = decision === "approve" ? "approved" : "rejected";
    // Claim the pending field first. The following statements are conditional on
    // this exact review timestamp, so a second admin action cannot apply the
    // same proposal or create duplicate history after the first review wins.
    // Make the pending-field claim and stale-value comparison one atomic
    // conditional write. Two different correction requests for the same field
    // can otherwise both pass the earlier JavaScript read before either batch
    // updates the profile.
    const claimSql = decision === "approve"
      ? `UPDATE site_change_request_fields SET status=?,reviewed_at=?,reviewed_by=?,rejection_reason=? WHERE id=? AND status='pending' AND EXISTS (SELECT 1 FROM site_profiles WHERE site_id=? AND ${profileColumn} IS ?)`
      : `UPDATE site_change_request_fields SET status=?,reviewed_at=?,reviewed_by=?,rejection_reason=? WHERE id=? AND status='pending'`;
    const claim = decision === "approve"
      ? env.DB.prepare(claimSql).bind(nextStatus,now,reviewToken,null,fieldId,field.site_id,profile[profileColumn])
      : env.DB.prepare(claimSql).bind(nextStatus,now,reviewToken,cleanText(body.rejection_reason,1000),fieldId);
    statements.push(claim);
    if (decision === "approve") {
      const col = JSON_PROFILE_FIELDS.has(field.field_path) ? `${field.field_path}_json` : field.field_path;
      if (!PROFILE_FIELDS.has(field.field_path)) throw new Error("Stored field path is invalid.");
      const rectifierForCheck = field.field_path === "rectifier" ? value : safeJsonObject(profile.rectifier_json);
      const smpsForCheck = field.field_path === "smps" ? value : safeJsonObject(profile.smps_json);
      if (smpsForCheck?.make && (!rectifierForCheck?.make || smpsForCheck.make.toLowerCase() !== rectifierForCheck.make.toLowerCase())) {
        throw new Error("SMPS make must match the rectifier make. Correct the rectifier or SMPS proposal first.");
      }
      if (field.field_path === "network_type" && !["4G", "5G", "BOTH"].includes(String(value).toUpperCase())) throw new Error("Stored network type is invalid.");
      const dbValue = JSON_PROFILE_FIELDS.has(field.field_path) ? (value == null ? null : JSON.stringify(value)) : value;
      const allowedColumns = {site_name:"site_name",network_type:"network_type",address:"address",latitude:"latitude",longitude:"longitude",landowner_name:"landowner_name",landowner_phone:"landowner_phone",battery_json:"battery_json",rectifier_json:"rectifier_json",smps_json:"smps_json",dg_json:"dg_json",solar_json:"solar_json"};
      const safeColumn = allowedColumns[col]; if (!safeColumn) throw new Error("Field path is not allowed.");
      statements.push(env.DB.prepare(`UPDATE site_profiles SET ${safeColumn}=?,updated_at=?,updated_by=? WHERE site_id=? AND EXISTS (SELECT 1 FROM site_change_request_fields WHERE id=? AND status='approved' AND reviewed_by=?)`).bind(dbValue,now,reviewer,field.site_id,fieldId,reviewToken));
    }
    statements.push(
      env.DB.prepare(`INSERT INTO site_change_history(site_id,request_id,field_path,old_value_json,new_value_json,action,employee_name,employee_id,reviewed_by,changed_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM site_change_request_fields WHERE id=? AND status=? AND reviewed_by=?)`).bind(field.site_id,field.request_id,field.field_path,field.old_value_json,field.proposed_value_json,nextStatus,field.employee_name,field.employee_id,reviewer,now,fieldId,nextStatus,reviewToken),
      env.DB.prepare(`UPDATE site_change_requests SET status=CASE WHEN EXISTS(SELECT 1 FROM site_change_request_fields WHERE request_id=? AND status='pending') THEN 'partially_reviewed' ELSE 'completed' END,reviewed_at=?,reviewed_by=? WHERE id=? AND EXISTS (SELECT 1 FROM site_change_request_fields WHERE id=? AND status=? AND reviewed_by=?)`).bind(field.request_id,now,reviewer,field.request_id,fieldId,nextStatus,reviewToken)
    );
    const results = await env.DB.batch(statements);
    if (!results?.[0]?.meta?.changes) return json({success:false,error:"This field was already reviewed by another admin."},409);
    return json({success:true,message:decision === "approve" ? "Field approved and site profile updated." : "Field rejected."});
  } catch(error) { return json({success:false,error:error.message || "Unable to review field."},400); }
}

async function getSiteChangeHistory(request, env) {
  const denied = adminOrResponse(request, env); if (denied) return denied;
  const url = new URL(request.url); const siteId = normalizeSiteId(url.searchParams.get("site_id") || "");
  try {
    const result = siteId
      ? await env.DB.prepare(`SELECT * FROM site_change_history WHERE LOWER(site_id)=LOWER(?) ORDER BY changed_at DESC LIMIT 500`).bind(siteId).all()
      : await env.DB.prepare(`SELECT * FROM site_change_history ORDER BY changed_at DESC LIMIT 500`).all();
    return json({success:true,history:(result.results || []).map(row=>({...row,old_value:parseJsonValue(row.old_value_json),new_value:parseJsonValue(row.new_value_json)}))});
  } catch(error) { return json({success:false,error:error.message || "Unable to load history."},500); }
}

// ============================================================
// MAIN ROUTER
// ============================================================

export default {

  async fetch(request, env, ctx) {

    const url =
      new URL(request.url);

    const path =
      url.pathname;

    const method =
      request.method.toUpperCase();


    try {

      if (path === "/api/admin/site-profiles" && method === "GET") return await listSiteProfiles(request, env);
      if (path === "/api/admin/site-profiles" && method === "POST") return await saveSiteProfile(request, env);
      if (path === "/api/admin/site-profiles/status" && method === "POST") return await setSiteActive(request, env);
      if (path === "/api/site-change-request" && method === "POST") return await submitSiteChangeRequest(request, env);
      if (path === "/api/admin/site-change-requests" && method === "GET") return await getSiteChangeRequests(request, env);
      if (path === "/api/admin/site-change-review" && method === "POST") return await reviewSiteChangeField(request, env);
      if (path === "/api/admin/site-change-history" && method === "GET") return await getSiteChangeHistory(request, env);

      // ------------------------------------------------------
      // CALCULATOR
      // ------------------------------------------------------

      if (
        path === "/api/calculate" &&
        method === "POST"
      ) {

        return await calculate(
          request,
          env
        );

      }

            if (
        path === "/api/estimate" &&
        method === "POST"
      ) {
        return await estimateFromFuel(request, env);
      }
      


      // ------------------------------------------------------
      // SITE LOOKUP
      // ------------------------------------------------------

      if (
        path === "/api/site" &&
        method === "GET"
      ) {

        return await getSite(
          request,
          env
        );

      }


      // ------------------------------------------------------
      // PUBLIC SAVE REQUEST
      // ------------------------------------------------------

      if (
        path === "/api/save-request" &&
        method === "POST"
      ) {

        return await createSaveRequest(
          request,
          env
        );

      }


      // ------------------------------------------------------
      // ADMIN SAVE REQUESTS
      // ------------------------------------------------------

      if (
        path === "/api/admin/save-requests" &&
        method === "GET"
      ) {

        return await getSaveRequests(
          request,
          env
        );

      }


      // ------------------------------------------------------
      // ADMIN APPROVE / REJECT
      // ------------------------------------------------------

      if (
        path === "/api/admin/save-request/review" &&
        method === "POST"
      ) {

        return await reviewSaveRequest(
          request,
          env
        );

      }


      // ------------------------------------------------------
      // ADMIN UPDATE SITE
      // ------------------------------------------------------

      if (
        path === "/api/admin/update-site" &&
        method === "POST"
      ) {

        return await updateSite(
          request,
          env
        );

      }


      // ------------------------------------------------------
      // ADMIN OCR
      // ------------------------------------------------------

      if (
        path === "/api/admin/extract-image" &&
        method === "POST"
      ) {

        return await extractImage(
          request,
          env
        );

      }


      // ------------------------------------------------------
      // ADMIN LLAMA AGREEMENT
      // ------------------------------------------------------

      if (
        path === "/api/admin/agree-llama" &&
        method === "POST"
      ) {

        return await agreeLlama(
          request,
          env
        );

      }


      // ------------------------------------------------------
      // DEBUG
      // ------------------------------------------------------

      if (
        path === "/api/debug" &&
        method === "GET"
      ) {

        return await debugConfig(
          request,
          env
        );

      }


      // ------------------------------------------------------
      // OLD DIRECT SAVE
      // ADMIN ONLY
      // ------------------------------------------------------

      if (
        path === "/api/save-site" &&
        method === "POST"
      ) {

        return await saveCalculatorSite(
          request,
          env
        );

      }


      // ------------------------------------------------------
      // STATIC ASSETS
      // ------------------------------------------------------

      if (env.ASSETS) {

        return await env.ASSETS.fetch(
          request
        );

      }


      return new Response(
        "Not Found",
        {
          status: 404,
          headers: {
            "Content-Type":
              "text/plain; charset=utf-8"
          }
        }
      );


    } catch (error) {

      console.error(
        "Worker router error:",
        error
      );


      return json(
        {
          success: false,
          error:
            error?.message ||
            "Internal server error."
        },
        500
      );

    }

  }

};