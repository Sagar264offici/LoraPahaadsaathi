import os
import subprocess

HTML_CONTENT = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>PahaadSaathi — Viva, Evaluation & Technical Defense Master Guide</title>
<style>
  @page {
    size: A4;
    margin: 18mm 16mm 18mm 16mm;
    @bottom-right {
      content: counter(page);
      font-size: 9pt;
      font-family: monospace;
      color: #64748b;
    }
  }

  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #0f172a;
    line-height: 1.5;
    font-size: 10pt;
    margin: 0;
    padding: 0;
  }

  /* Cover Header */
  .cover {
    border-bottom: 2px solid #0f172a;
    padding-bottom: 20px;
    margin-bottom: 26px;
  }
  .doc-tag {
    font-size: 8pt;
    letter-spacing: 1.5px;
    text-transform: uppercase;
    font-weight: 700;
    color: #047857;
    margin-bottom: 6px;
  }
  h1 {
    font-size: 22pt;
    font-weight: 800;
    margin: 0 0 6px 0;
    letter-spacing: -0.5px;
    color: #090d14;
  }
  .doc-sub {
    font-size: 11pt;
    color: #475569;
    margin: 0 0 14px 0;
  }
  .meta-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 10px 14px;
    font-size: 8.5pt;
  }
  .meta-item strong {
    display: block;
    color: #64748b;
    font-size: 7.5pt;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  /* Chapter Sections */
  .chapter {
    margin-top: 28px;
    page-break-before: auto;
  }
  .chapter-header {
    border-bottom: 1.5px solid #0f172a;
    padding-bottom: 4px;
    margin-bottom: 16px;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
  }
  .chapter-title {
    font-size: 13pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: #0f172a;
    margin: 0;
  }
  .chapter-num {
    font-size: 9pt;
    font-weight: 700;
    font-family: monospace;
    color: #047857;
  }

  /* Question Card */
  .qa-card {
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    margin-bottom: 14px;
    padding: 12px 14px;
    page-break-inside: avoid;
  }
  .qa-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 8px;
  }
  .qa-title {
    font-size: 10.5pt;
    font-weight: 700;
    color: #0f172a;
    flex: 1;
    margin: 0;
    line-height: 1.35;
  }
  .badge {
    font-size: 7.5pt;
    font-weight: 700;
    letter-spacing: 0.4px;
    text-transform: uppercase;
    padding: 2px 7px;
    border-radius: 4px;
    margin-left: 10px;
    white-space: nowrap;
  }
  .badge-core { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
  .badge-trap { background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; }
  .badge-rf { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; }
  .badge-cloud { background: #f5f3ff; color: #6d28d9; border: 1px solid #ddd6fe; }

  .motivation {
    background: #f8fafc;
    border-left: 3px solid #64748b;
    padding: 6px 10px;
    font-size: 8.5pt;
    color: #475569;
    margin-bottom: 8px;
    border-radius: 0 4px 4px 0;
  }
  .motivation strong {
    color: #0f172a;
  }

  .answer {
    font-size: 9.5pt;
    color: #1e293b;
    line-height: 1.45;
  }
  .answer p {
    margin: 0 0 6px 0;
  }
  .answer p:last-child {
    margin: 0;
  }
  .answer strong {
    color: #090d14;
  }

  /* Tables */
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 8.5pt;
    margin: 10px 0;
    page-break-inside: avoid;
  }
  th, td {
    border: 1px solid #cbd5e1;
    padding: 6px 8px;
    text-align: left;
  }
  th {
    background: #f1f5f9;
    font-weight: 700;
    color: #0f172a;
  }
  tr:nth-child(even) td {
    background: #f8fafc;
  }

  /* Code and Formulas */
  code {
    font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, Courier, monospace;
    font-size: 8.5pt;
    background: #f1f5f9;
    padding: 1px 4px;
    border-radius: 3px;
    color: #090d14;
    border: 1px solid #e2e8f0;
  }
  .formula-box {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 4px;
    padding: 6px 10px;
    font-family: monospace;
    font-size: 8.5pt;
    margin: 6px 0;
  }
</style>
</head>
<body>

<div class="cover">
  <div class="doc-tag">PahaadSaathi &middot; Mountain Landslide & Highway Corridor Safety</div>
  <h1>Viva Voce, Technical Defense & Evaluation Master Q&A</h1>
  <div class="doc-sub">Comprehensive Question Bank Covering Embedded Hardware, WPC Spectrum Regulations, RF Signal Physics, Cloud Edge Architecture, and Mission-Critical Operations</div>
  
  <div class="meta-grid">
    <div class="meta-item"><strong>Target Platform</strong>Arduino UNO &middot; ESP32 &middot; HC-12 &middot; React Native</div>
    <div class="meta-item"><strong>RF Operating Band</strong>433.0 MHz (HC-12) / 865-867 MHz (LoRa)</div>
    <div class="meta-item"><strong>Wire Protocol</strong>Canonical PS1 &middot; CRC-16/CCITT-FALSE</div>
    <div class="meta-item"><strong>Document Type</strong>Evaluator &amp; Viva Voce Defense Guide</div>
  </div>
</div>

<!-- CHAPTER 1: RF REGULATIONS & GOVERNMENT SPECTRUM LIMITS -->
<div class="chapter">
  <div class="chapter-header">
    <h2 class="chapter-title">Chapter 1: Indian Government RF Regulations &amp; Spectrum Limits</h2>
    <span class="chapter-num">SECTION 01</span>
  </div>

  <div class="qa-card">
    <div class="qa-header">
      <h3 class="qa-title">Q1.1: What are the government limits and legal regulations on LoRa and RF networks in India?</h3>
      <span class="badge badge-rf">Legal / WPC</span>
    </div>
    <div class="motivation"><strong>Why Evaluator Asks:</strong> They want to test whether your hardware deployment is legally compliant with Indian telecommunications law or operating on illegal pirate frequencies.</div>
    <div class="answer">
      <p>In India, radio frequency allocation is governed by the <strong>Wireless Planning & Coordination (WPC) Wing</strong> of the <strong>Ministry of Communications / Department of Telecommunications (DoT)</strong> under the <strong>National Frequency Allocation Plan (NFAP)</strong>.</p>
      <table>
        <thead>
          <tr>
            <th>Frequency Band</th>
            <th>WPC Legal Status in India</th>
            <th>Max Radiated Power (EIRP)</th>
            <th>Duty Cycle Limit</th>
            <th>Intended Use Case</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>865.0 &ndash; 867.0 MHz</strong></td>
            <td><strong>De-licensed (License-Exempt)</strong> via Gazette GSR 564(E)</td>
            <td><strong>1 Watt (30 dBm)</strong> EIRP</td>
            <td><strong>1%</strong> (or Listen-Before-Talk)</td>
            <td>Standard Indian LoRa / LoRaWAN IoT telemetry</td>
          </tr>
          <tr>
            <td><strong>433.05 &ndash; 434.79 MHz</strong></td>
            <td><strong>De-licensed</strong> for Low Power Short-Range Devices (SRD)</td>
            <td><strong>10 mW (10 dBm)</strong> or up to 100 mW</td>
            <td><strong>1%</strong> (Max 36s transmit / hr)</td>
            <td>Low-power telemetry (HC-12 / ISM transceivers)</td>
          </tr>
          <tr>
            <td><strong>868.0 &ndash; 870.0 MHz</strong></td>
            <td><strong>RESTRICTED in India</strong> (EU standard, overlaps telecom)</td>
            <td>Requires WPC Commercial License</td>
            <td>N/A without license</td>
            <td>Overlaps Indian cellular/defense spectrum bands</td>
          </tr>
          <tr>
            <td><strong>902.0 &ndash; 928.0 MHz</strong></td>
            <td><strong>RESTRICTED in India</strong> (US FCC standard)</td>
            <td>Requires WPC Commercial License</td>
            <td>N/A without license</td>
            <td>Overlaps GSM-900 / LTE Band 8 cellular uplink</td>
          </tr>
        </tbody>
      </table>
      <p><strong>PahaadSaathi Compliance:</strong> Our HC-12 transceivers operate in the de-licensed <code>433.05 - 434.79 MHz</code> band configured at transmit power level <code>FU3 / P8 (20 dBm / 100 mW max)</code>, operating at a duty cycle under <code>0.05%</code> (well within the legal 1% threshold).</p>
    </div>
  </div>

  <div class="qa-card">
    <div class="qa-header">
      <h3 class="qa-title">Q1.2: What is the Duty Cycle limit, and how does your code satisfy it?</h3>
      <span class="badge badge-rf">RF Regulation</span>
    </div>
    <div class="motivation"><strong>Why Evaluator Asks:</strong> They want to verify you aren't broadcasting continuously and jamming emergency radio channels.</div>
    <div class="answer">
      <p><strong>Duty Cycle</strong> is the fraction of time an RF transmitter is actively broadcasting over the air in any 1-hour window:</p>
      <div class="formula-box">Duty Cycle (%) = (Total Airtime on Frequency / Total Observation Window) &times; 100%</div>
      <p>WPC and ITU regulations mandate a maximum <strong>1% duty cycle</strong> in unlicensed sub-GHz bands (no more than 36 seconds of transmission per hour). In PahaadSaathi:</p>
      <ul>
        <li>Our PS1 packet length is ~65 bytes transmitted at 9600 bps, taking approximately <strong>68 ms of airtime</strong>.</li>
        <li>Routine sensor heartbeats are sent every <strong>30 seconds</strong> (120 transmissions per hour = 8.16 seconds total airtime).</li>
        <li><code>Duty Cycle = (8.16s / 3600s) &times; 100% = 0.22%</code>, safely below the 1.0% statutory ceiling.</li>
      </ul>
    </div>
  </div>
</div>

<!-- CHAPTER 2: RF SIGNAL METRICS, NOISE, PATH LOSS & MOUNTAIN PHYSICS -->
<div class="chapter">
  <div class="chapter-header">
    <h2 class="chapter-title">Chapter 2: Signal Metrics, Noise, Path Loss &amp; Mountain Physics</h2>
    <span class="chapter-num">SECTION 02</span>
  </div>

  <div class="qa-card">
    <div class="qa-header">
      <h3 class="qa-title">Q2.1: Explain RSSI, Noise Floor, and SNR. How do they affect sensor packet reception?</h3>
      <span class="badge badge-rf">RF Physics</span>
    </div>
    <div class="motivation"><strong>Why Evaluator Asks:</strong> Directly addressing what the evaluator asked about the "noise of the signal".</div>
    <div class="answer">
      <p>In telecommunication and wireless sensor networks, reception quality is dictated by three interdependent metrics:</p>
      <ul>
        <li><strong>RSSI (Received Signal Strength Indicator):</strong> Measured in <code>dBm</code> (decibel-milliwatts). Represents the total incoming power detected by the receiver antenna. A strong signal is around <code>-50 dBm</code>; a usable threshold is around <code>-105 dBm</code>; the receiver stops hearing packets below its sensitivity limit (e.g., <code>-117 dBm</code> on HC-12, <code>-148 dBm</code> on LoRa SX1262).</li>
        <li><strong>Noise Floor (N):</strong> The background thermal and electromagnetic noise power present in the channel, calculated via the Johnson-Nyquist formula:
          <div class="formula-box">N = k &times; T &times; B &nbsp;&nbsp;(where k = Boltzmann's constant, T = Temp in Kelvin, B = Bandwidth in Hz)</div>
          For a typical 125 kHz channel at 25&deg;C, thermal noise is approximately <code>-123 dBm</code>. In real mountain valleys, atmospheric noise and gateway electronics push the real noise floor to around <code>-110 to -115 dBm</code>.
        </li>
        <li><strong>SNR (Signal-to-Noise Ratio):</strong> The ratio of desired signal power to background noise power:
          <div class="formula-box">SNR (dB) = RSSI (dBm) &minus; Noise Floor (dBm)</div>
          In FSK radio (like default HC-12), the receiver requires a <strong>positive SNR</strong> (typically &gt; +6 dB to +10 dB) to decode data. In LoRa (Chirp Spread Spectrum), processing gain allows demodulating signals <strong>below the noise floor</strong> (down to &minus;7.5 dB at SF7, and &minus;20 dB at SF12).
        </li>
      </ul>
    </div>
  </div>

  <div class="qa-card">
    <div class="qa-header">
      <h3 class="qa-title">Q2.2: What happens when signal noise causes bit flips? How does your code protect against corrupted telemetry?</h3>
      <span class="badge badge-core">Data Integrity</span>
    </div>
    <div class="motivation"><strong>Why Evaluator Asks:</strong> Testing error detection mechanisms when operating in noisy, lightning-prone mountain environments.</div>
    <div class="answer">
      <p>When atmospheric noise or weak RSSI degrades the SNR, bit errors occur in the UART frame. To prevent garbled data (e.g., a reading of <code>0</code> turning into <code>9999</code>) from triggering false disaster dispatches, we enforce a strict <strong>CRC-16/CCITT-FALSE</strong> check:</p>
      <ul>
        <li>Before transmission on the Arduino UNO, <code>computeCrc16()</code> computes a 16-bit cyclic redundancy check (polynomial <code>0x1021</code>, initial value <code>0xFFFF</code>) over the payload string.</li>
        <li>The ESP32 gateway receives the string, parses the expected CRC, recalculates the CRC-16 across the payload, and validates equality.</li>
        <li>If even a single bit in the sequence number, node ID, or transducer value is inverted by RF noise, the computed CRC fails, and the frame is rejected before touching the database or mobile app.</li>
      </ul>
    </div>
  </div>

  <div class="qa-card">
    <div class="qa-header">
      <h3 class="qa-title">Q2.3: How does mountain topography affect RF propagation? What is the Fresnel Zone?</h3>
      <span class="badge badge-rf">Propagation</span>
    </div>
    <div class="motivation"><strong>Why Evaluator Asks:</strong> Testing your understanding of high-altitude mountain chasm wave propagation.</div>
    <div class="answer">
      <p>In the Himalayas (NH-58 Chamoli/Rishikesh-Badrinath corridor), radio waves do not travel in ideal free space:</p>
      <ul>
        <li><strong>Fresnel Zone:</strong> An elliptical cross-section around the line-of-sight between transmitter and receiver. The 1st Fresnel zone radius is calculated as:
          <div class="formula-box">r = 8.65 &times; &radic;(d / f) &nbsp;&nbsp;(where d = distance in km, f = frequency in GHz)</div>
          At 433 MHz over 1 km, the radius is approximately 13.2 meters. If granite canyon walls, road cuts, or pine trees obstruct more than 40% of this radius, heavy signal diffraction and attenuation occur.
        </li>
        <li><strong>Multipath Fading & Knife-Edge Diffraction:</strong> Signals bounce off rock faces, causing phase-delayed replicas to arrive at the antenna, resulting in destructive interference. We combat this by using sub-GHz frequencies (433 MHz) which diffract over ridge crests much better than 2.4 GHz.</li>
      </ul>
    </div>
  </div>
</div>

<!-- CHAPTER 3: EMBEDDED HARDWARE & ARDUINO CODE -->
<div class="chapter">
  <div class="chapter-header">
    <h2 class="chapter-title">Chapter 3: Embedded Hardware &amp; Arduino Firmware</h2>
    <span class="chapter-num">SECTION 03</span>
  </div>

  <div class="qa-card">
    <div class="qa-header">
      <h3 class="qa-title">Q3.1: Why use both the SW-420 and the MPU6050? Isn't one sensor sufficient?</h3>
      <span class="badge badge-trap">Evaluator Trap</span>
    </div>
    <div class="motivation"><strong>Why Evaluator Asks:</strong> Classic sensor fusion defense question.</div>
    <div class="answer">
      <p><strong>A single SW-420 cannot reliably detect a landslide.</strong> The SW-420 is a basic mechanical spring-piezo switch that momentarily bridges contact upon high-frequency shock. A passing heavy dump truck, thunderclap, or road drill triggers the SW-420 switch.</p>
      <p>The <strong>MPU6050</strong> contains a 3-axis MEMS accelerometer and 3-axis gyroscope. True geological slope failure produces sustained low-frequency gravitational acceleration vector changes (&Delta;g) and angular rotation (&Delta;&theta; in degrees/sec).</p>
      <p><strong>The Sensor Fusion Strategy:</strong> The SW-420 acts as an instant, zero-latency wake-up interrupt on pin <code>D2</code> (Hardware Interrupt <code>INT0</code>), while the MPU6050 performs cross-axis verification over I2C (address <code>0x68</code>). A disaster is only flagged when vibration is corroborated by structural tilt or displacement.</p>
    </div>
  </div>

  <div class="qa-card">
    <div class="qa-header">
      <h3 class="qa-title">Q3.2: How does the buzzer function? Does it block the loop execution?</h3>
      <span class="badge badge-core">Firmware Architecture</span>
    </div>
    <div class="motivation"><strong>Why Evaluator Asks:</strong> Checking for blocking delay() calls in time-critical safety software.</div>
    <div class="answer">
      <p>The buzzer is connected to digital pin <code>D6</code> and is <strong>strictly non-blocking</strong>:</p>
      <ul>
        <li>When a hazard threshold triggers, <code>buzzerAlert()</code> records <code>buzzerStartedMs = millis()</code> and sets <code>buzzerSounding = true</code>, immediately driving <code>digitalWrite(BUZZER_PIN, HIGH)</code>.</li>
        <li>On every cycle of <code>loop()</code>, <code>updateBuzzer()</code> verifies whether <code>millis() - buzzerStartedMs &gt;= BUZZER_DURATION_MS (2000 ms)</code>.</li>
        <li>Once 2,000 ms elapses, the buzzer pin is driven <code>LOW</code> without using <code>delay(2000)</code>, ensuring the microcontroller never pauses and never drops incoming RF or interrupt pulses.</li>
      </ul>
    </div>
  </div>

  <div class="qa-card">
    <div class="qa-header">
      <h3 class="qa-title">Q3.3: How do you guarantee unique packet sequence numbers if the Arduino Uno reboots?</h3>
      <span class="badge badge-core">Firmware Durability</span>
    </div>
    <div class="motivation"><strong>Why Evaluator Asks:</strong> Testing replay attack prevention and boot cycle tracking.</div>
    <div class="answer">
      <p>In <code>PahaadSaathi_Uno_HC12_TX.ino</code>, we store a persistent <code>bootId</code> in the ATmega328P internal EEPROM at <code>EEPROM_BOOT_ADDR (2)</code>, guarded by a magic byte sanity check at <code>EEPROM_MAGIC_ADDR (0)</code>:</p>
      <ul>
        <li>On cold boot, <code>loadAndIncrementBootId()</code> verifies <code>magic == 0x5053</code>.</li>
        <li>It reads the existing <code>bootId</code>, increments it by 1, and writes it back to EEPROM.</li>
        <li>Every transmitted packet carries both <code>bootId</code> and <code>seqNum</code>. Even if the sequence resets to 0 after power loss, the incremented <code>bootId</code> prevents the gateway from confusing new packets with historical ones.</li>
      </ul>
    </div>
  </div>
</div>

<!-- CHAPTER 4: GATEWAY & EDGE ARCHITECTURE -->
<div class="chapter">
  <div class="chapter-header">
    <h2 class="chapter-title">Chapter 4: Edge Gateway &amp; Cryptographic Security</h2>
    <span class="chapter-num">SECTION 04</span>
  </div>

  <div class="qa-card">
    <div class="qa-header">
      <h3 class="qa-title">Q4.1: What happens if the ESP32 gateway loses cellular / Wi-Fi connection?</h3>
      <span class="badge badge-core">Offline Durability</span>
    </div>
    <div class="motivation"><strong>Why Evaluator Asks:</strong> Mountain edge hardware inevitably loses cellular connection during landslides.</div>
    <div class="answer">
      <p>The gateway uses an <strong>offline-first local flash spooling</strong> architecture:</p>
      <ul>
        <li>When an RF frame arrives over UART and passes CRC-16 check, it is <strong>durably appended</strong> to the ESP32 SPI flash memory via <strong>LittleFS</strong> in <code>/ps_queue.jsonl</code> before acknowledging to the node.</li>
        <li>If Wi-Fi / cellular uplink is offline, packets accumulate safely on flash storage.</li>
        <li>A background connection daemon detects internet recovery, reads the queue file line-by-line, and synchronizes backlog events to Supabase via HTTPS POST in strict chronological order.</li>
      </ul>
    </div>
  </div>

  <div class="qa-card">
    <div class="qa-header">
      <h3 class="qa-title">Q4.2: How do you prevent a hacker from forging sensor packets into your cloud backend?</h3>
      <span class="badge badge-cloud">Security / HMAC</span>
    </div>
    <div class="motivation"><strong>Why Evaluator Asks:</strong> Assessing cloud API security and vulnerability to denial-of-service or false alarms.</div>
    <div class="answer">
      <p>We do not expose direct unauthenticated database endpoints. Communication between the edge gateway and Supabase Edge Functions is secured using <strong>HMAC-SHA256 (Hash-based Message Authentication Code)</strong>:</p>
      <ul>
        <li>The ESP32 uses <code>mbedtls/md.h</code> to compute a cryptographic signature across the HTTP request body using a 256-bit secret key known only to the gateway and backend.</li>
        <li>The digest is transmitted in the <code>X-Gateway-Signature</code> HTTP header.</li>
        <li>The Supabase Edge Function recomputes the HMAC hash using its server-side secret environment variable. Any request with a missing, expired, or mismatched signature is rejected with HTTP 401 Unauthorized.</li>
      </ul>
    </div>
  </div>
</div>

<!-- CHAPTER 5: CLOUD CORE, AI & ROUTING -->
<div class="chapter">
  <div class="chapter-header">
    <h2 class="chapter-title">Chapter 5: Cloud Core, AI Moderation &amp; Routing Engine</h2>
    <span class="chapter-num">SECTION 05</span>
  </div>

  <div class="qa-card">
    <div class="qa-header">
      <h3 class="qa-title">Q5.1: How does the AI Vision moderation engine filter citizen disaster reports?</h3>
      <span class="badge badge-cloud">Multimodal AI</span>
    </div>
    <div class="motivation"><strong>Why Evaluator Asks:</strong> Proving the AI component solves a real operational problem rather than being an unused gimmick.</div>
    <div class="answer">
      <p>During road blockages, civilian users upload photos to report conditions. A control room cannot manually triage thousands of pictures. When a photo is uploaded to Supabase Storage:</p>
      <ul>
        <li>An Edge Function triggers an inference request to an <strong>NVIDIA Multimodal Vision Model (VLM)</strong>.</li>
        <li>The model parses terrain features and outputs structured JSON: <code>is_road_hazard (bool)</code>, <code>hazard_category (string)</code>, and <code>confidence_score (0.0 - 1.0)</code>.</li>
        <li>High-confidence spam (selfies, food, dark photos) is non-destructively quarantined in moderation without dispatcher intervention. Verified damage reports escalate directly to the live Operations map.</li>
      </ul>
    </div>
  </div>

  <div class="qa-card">
    <div class="qa-header">
      <h3 class="qa-title">Q5.2: How does the system dynamically reroute vehicles when a road collapses?</h3>
      <span class="badge badge-cloud">GIS / Routing</span>
    </div>
    <div class="motivation"><strong>Why Evaluator Asks:</strong> Testing real-world GIS and emergency rescue logistics integration.</div>
    <div class="answer">
      <p>We integrate the open-source <strong>Valhalla routing engine</strong> with live PostGIS geographic polygon exclusions:</p>
      <ul>
        <li>When an operator confirms a road breach, an entry is written to <code>road_closures</code> with geographic bounding coordinates.</li>
        <li>When calculating rescue routes or civilian evacuation paths, our application sends dynamic <code>exclude_polygons</code> to Valhalla.</li>
        <li>Valhalla severs the roadway segment graph and recalculates the safest detour. If a corridor has no alternative bypass (common on single NH highways), it outputs an explicit <code>NO_SAFE_ROUTE</code> warning.</li>
      </ul>
    </div>
  </div>
</div>

<!-- CHAPTER 6: FRONTEND & OPERATIONS DESIGN -->
<div class="chapter">
  <div class="chapter-header">
    <h2 class="chapter-title">Chapter 6: Field Operations UI &amp; Mission-Critical Design</h2>
    <span class="chapter-num">SECTION 06</span>
  </div>

  <div class="qa-card">
    <div class="qa-header">
      <h3 class="qa-title">Q6.1: What is the 70 / 20 / 10 UI rule, and why is it essential for emergency systems?</h3>
      <span class="badge badge-core">UI/UX Architecture</span>
    </div>
    <div class="motivation"><strong>Why Evaluator Asks:</strong> Checking whether your user interface is engineered for real-life responder readability under stress.</div>
    <div class="answer">
      <p>Generic SaaS templates overwhelm operators with colorful cards, pastel badges, and distracting gradients. We apply a strict <strong>70 / 20 / 10 visual architecture</strong>:</p>
      <ul>
        <li><strong>70% Neutral Base:</strong> Dark obsidian slate (<code>#080C14</code> / <code>#0F1522</code>) or crisp cool mist (<code>#F4F6F9</code> / <code>#FFFFFF</code>) surfaces. Provides a quiet, non-distracting canvas.</li>
        <li><strong>20% Structure &amp; Legibility:</strong> Subtle neutral borders, clean dividers, and high-contrast tabular typography (crisp white and slate metadata).</li>
        <li><strong>10% Intentional Accent Punch:</strong> Alpine safety emerald (<code>#10B981</code>) for link status, and signal red (<code>#EF4444</code>) <strong>strictly reserved for active hazards and SOS triggers</strong>.</li>
      </ul>
    </div>
  </div>

  <div class="qa-card">
    <div class="qa-header">
      <h3 class="qa-title">Q6.2: Why did you eliminate decorative drop-shadows and cartoon illustrations?</h3>
      <span class="badge badge-core">Performance & UX</span>
    </div>
    <div class="motivation"><strong>Why Evaluator Asks:</strong> Proving software is designed for field use rather than social media mockups.</div>
    <div class="answer">
      <p>In high-altitude sunlight and on low-spec responder smartphones, heavy box-shadows and SVG vector art cause GPU render overhead and reduce contrast. Real mission-critical consoles (such as Bloomberg, Linear, and USGS seismological monitors) use flat structural layouts, 1px borders, compact tabular metrics, and direct touch targets for maximum operational speed.</p>
    </div>
  </div>
</div>

</body>
</html>
"""

def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    workspace_dir = os.path.dirname(script_dir)
    html_path = os.path.join(workspace_dir, "docs", "viva_qa.html")
    pdf_workspace_path = os.path.join(workspace_dir, "docs", "PahaadSaathi_Viva_Defense_QA.pdf")
    pdf_artifact_path = "/Users/ashupathak/.gemini/antigravity/brain/8f87c569-ac4a-4af3-a3b0-965b74e4aaac/PahaadSaathi_Viva_Defense_QA.pdf"

    # Write HTML
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(HTML_CONTENT)
    print(f"Wrote HTML source: {html_path}")

    # Render via Chrome headless
    chrome_path = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    cmd = [
        chrome_path,
        "--headless",
        "--disable-gpu",
        "--no-pdf-header-footer",
        f"--print-to-pdf={pdf_workspace_path}",
        html_path
    ]
    print("Executing Chrome headless print-to-pdf...")
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print("Chrome error:", res.stderr)
        raise SystemExit(res.returncode)

    file_size_kb = os.path.getsize(pdf_workspace_path) / 1024.0
    print(f"SUCCESS: Generated PDF ({file_size_kb:.1f} KB)")
    print(f"Saved to: {pdf_workspace_path}")

    # Copy to artifact directory
    subprocess.run(["cp", pdf_workspace_path, pdf_artifact_path], check=True)
    print(f"Copied to artifact directory: {pdf_artifact_path}")

if __name__ == "__main__":
    main()
