# add_demo_data.ps1 - adds demo batches, journey steps, a recall, and hotspot reports
$ErrorActionPreference = "Continue"
$base = "http://127.0.0.1:8000"
$printed = "C:\Users\aaayu\OneDrive\Desktop\MediTrace\printed"

function Get-Token($user, $pass) {
    $r = Invoke-RestMethod -Uri "$base/auth/login" -Method Post -Body @{ username = $user; password = $pass }
    return $r.access_token
}

Write-Host "Logging in as manufacturer..." -ForegroundColor Cyan
$token = Get-Token "maker" "maker123"
$h = @{ Authorization = "Bearer $token" }

# 1. New batches with journey steps (one batch has a missing step on purpose)
$plan = @(
    @{ code = "B010"; steps = @("factory","distributor","pharmacy"); places = @("Kolkata Plant","Siliguri Hub","Jalpaiguri Pharmacy") },
    @{ code = "B011"; steps = @("factory","distributor","pharmacy"); places = @("Mumbai Plant","Pune Hub","Mumbai Pharmacy") },
    @{ code = "B012"; steps = @("factory","pharmacy");              places = @("Patna Plant","Patna Pharmacy") },
    @{ code = "B013"; steps = @("factory","distributor","pharmacy"); places = @("Guwahati Plant","Guwahati Hub","Guwahati Pharmacy") },
    @{ code = "B014"; steps = @("factory","distributor");           places = @("Lucknow Plant","Lucknow Hub") },
    @{ code = "B015"; steps = @("factory","distributor","pharmacy"); places = @("Kolkata Plant","Kolkata Hub","Kolkata Pharmacy") }
)

foreach ($b in $plan) {
    try {
        Invoke-RestMethod -Uri "$base/batches" -Method Post -Headers $h -Body @{ code = $b.code; product_id = 1; count = 20 } | Out-Null
        Write-Host "Created batch $($b.code)" -ForegroundColor Green
    } catch {
        Write-Host "Batch $($b.code) skipped (may already exist)" -ForegroundColor Yellow
    }
    for ($k = 0; $k -lt $b.steps.Count; $k++) {
        try {
            Invoke-RestMethod -Uri "$base/batches/$($b.code)/handover" -Method Post -Headers $h -Body @{ step = $b.steps[$k]; location = $b.places[$k] } | Out-Null
        } catch {
            Write-Host "  Handover failed for $($b.code) $($b.steps[$k])" -ForegroundColor Yellow
        }
    }
}

# 2. Recall one batch so the recall demo works
try {
    Invoke-RestMethod -Uri "$base/batches/B015/recall" -Method Post -Headers $h | Out-Null
    Write-Host "Recalled batch B015" -ForegroundColor Green
} catch {
    Write-Host "Recall of B015 failed" -ForegroundColor Yellow
}

# 3. Suspect reports for the regulator hotspot view
$serials = @()
$serials += Import-Csv "$printed\B001_manifest.csv" | ForEach-Object { $_.serial }
$serials += Import-Csv "$printed\B002_manifest.csv" | ForEach-Object { $_.serial }

$hotspots = @(
    @{ city = "Siliguri";   lat = 26.7271; lng = 88.6393; count = 25 },
    @{ city = "Guwahati";   lat = 26.1445; lng = 91.7362; count = 22 },
    @{ city = "Kolkata";    lat = 22.5726; lng = 88.3639; count = 19 },
    @{ city = "Jalpaiguri"; lat = 26.5167; lng = 88.7333; count = 12 },
    @{ city = "Patna";      lat = 25.5941; lng = 85.1376; count = 8 },
    @{ city = "Lucknow";    lat = 26.8467; lng = 80.9462; count = 5 },
    @{ city = "Mumbai";     lat = 19.0760; lng = 72.8777; count = 3 }
)

$notes = @(
    "Price higher than MRP",
    "Tablets look different from usual",
    "Packaging spelling wrong",
    "Seal already scratched",
    "Sold without bill",
    "Batch number not readable"
)

$i = 0
foreach ($spot in $hotspots) {
    for ($n = 1; $n -le $spot.count; $n++) {
        $serial = $serials[$i % $serials.Count]
        $note = $notes[$n % $notes.Count]
        $i++
        try {
            Invoke-RestMethod -Uri "$base/reports" -Method Post -Body @{ serial = $serial; city = $spot.city; lat = $spot.lat; lng = $spot.lng; note = $note } | Out-Null
        } catch {
            Write-Host "Report failed: $($_.Exception.Message)" -ForegroundColor Red
        }
    }
    Write-Host "Added $($spot.count) reports for $($spot.city)" -ForegroundColor Green
}

Write-Host ""
Write-Host "Done. Refresh the app to see the new demo data." -ForegroundColor Cyan