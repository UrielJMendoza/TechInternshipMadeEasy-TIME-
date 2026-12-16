"use client";

import { useState } from "react";
import type { JobLevelFilter, PayBand, PayScale, PaySummary } from "@/lib/jobs";
import { Icon } from "./Icon";
import { FeedUpdate } from "./FeedUpdate";

type Unit = PayScale["unit"];
const money = (n: number) => "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const rateName = { hour: "Hourly", year: "Annual" };

function RateTile({ band, unit }: { band: PayBand; unit: Unit }) {
  return <a className="rate-tile" href={"/jobs?pay=" + unit + "&sort=pay"}>
    <span>{rateName[unit]} · {band.count.toLocaleString("en-US")} {band.count === 1 ? "job" : "jobs"} <Icon name="outbound" size={14} /></span>
    <strong>{band.median === null ? "No data" : money(band.median)}</strong>
    {band.count > 0 && <svg width="76" height="39" viewBox="0 0 76 39" aria-hidden="true">
      {band.steps.map(({ count, floor }, i) => {
        const height = Math.round(36 * count / band.count);
        return <rect key={floor} x={i * 13} y={39 - height} width="10" height={height} rx="3" />;
      })}
    </svg>}
  </a>;
}

export function PayStrip({ data }: { data: PaySummary }) {
  return <section className="pay-strip content-shell" aria-labelledby="pay-snapshot">
    <div>
      <h2 id="pay-snapshot">Median starting pay</h2>
      <a href="/jobs?pay=listed">{data.listed.toLocaleString("en-US")} jobs list pay <Icon name="arrow" size={15} /></a>
    </div>
    <RateTile unit="hour" band={data.hour} />
    <RateTile unit="year" band={data.year} />
    <a href="/pay" className="pay-guide-link">Explore pay <Icon name="arrow" /></a>
  </section>;
}

function Calculator({ unit, rate, high }: { unit: Unit; rate?: number; high?: number }) {
  const [custom, setCustom] = useState<string>();
  const [hours, setHours] = useState("40");
  const [weeks, setWeeks] = useState("12");
  const annual = unit === "year";
  const start = Number(custom ?? rate);
  const end = high ?? start;
  const valid = start > 0 && start <= (annual ? 10000000 : 1000) &&
    (annual || (Number(hours) > 0 && Number(hours) <= 168 && Number(weeks) >= 1 && Number(weeks) <= 52 && Number.isInteger(Number(weeks))));
  const amount = (factor: number) => start === end ? money(start * factor)
    : money(start * factor) + " to " + money(end * factor);
  return <div className="pay-calc">
    {high === undefined && <label>{rateName[unit]} pay ($)
      <input type="number" min="0.01" max={annual ? 10000000 : 1000} step="0.01" inputMode="decimal"
        value={custom ?? rate ?? ""} onChange={e => setCustom(e.target.value)} />
    </label>}
    {!annual && <div className="schedule-inputs">
      <label>Hours per week<input type="number" min="0.01" max="168" step="any" inputMode="decimal" value={hours} onChange={e => setHours(e.target.value)} /></label>
      <label>Weeks<input type="number" min="1" max="52" inputMode="numeric" value={weeks} onChange={e => setWeeks(e.target.value)} /></label>
    </div>}
    <div className="estimate" aria-live="polite">
      {valid ? <>
        <span>{annual ? "Monthly" : "Total"} before tax</span>
        <strong>{amount(annual ? 1 / 12 : Number(hours) * Number(weeks))}</strong>
        <span>{amount(annual ? 1 / 52 : Number(hours))} per week</span>
      </> : <span>{annual ? "Enter annual pay from $0.01 to $10,000,000." : "Enter a rate up to $1,000, up to 168 hours and 1 to 52 full weeks."}</span>}
    </div>
  </div>;
}

export function ListingEarnings({ scale }: { scale: PayScale }) {
  return <details className="listing-earnings">
    <summary><Icon name="money" />Estimate my {scale.unit === "hour" ? "earnings" : "monthly pay"} <Icon name="down" size={16} /></summary>
    <Calculator unit={scale.unit} rate={scale.min} high={scale.max} />
    <a href="/pay">Compare starting pay <Icon name="arrow" size={16} /></a>
  </details>;
}

export function PayGuide({ initial, level }: { initial: PaySummary; level: JobLevelFilter }) {
  const [data, setData] = useState(initial);
  const [unit, setUnit] = useState<Unit>(initial.hour.count || !initial.year.count ? "hour" : "year");
  const band = data[unit];
  const url = "/jobs?" + (level === "all" ? "" : "level=" + level + "&") + "pay=";
  const roles = [["all", "All roles"], ["internship", "Internships"], ["new-grad", "New grad"]];
  return <div className="content-shell pay-guide">
    <div className="pay-banner">
      <h1>What do jobs <em>pay?</em></h1>
      <p>Compare starting pay and see what you could earn.</p>
    </div>
    <div className="pay-toolbar">
      <nav aria-label="Role level">
        {roles.map(([id, name]) => <a key={id} aria-current={level === id ? "page" : undefined}
          href={id === "all" ? "/pay" : "/pay?level=" + id}>{name}</a>)}
      </nav>
      <FeedUpdate<PaySummary> url={"/api/jobs/highlights?level=" + level} time={data} apply={setData} />
    </div>
    <div className="pay-columns">
      <section className="pay-chart" aria-labelledby="chart-heading">
        <div className="pay-switch">
          {(["hour", "year"] as const).map(id => <button key={id} type="button" aria-pressed={id === unit}
            onClick={() => setUnit(id)}>{rateName[id]}</button>)}
        </div>
        <h2 id="chart-heading">Median starting pay</h2>
        <div className="pay-number" aria-live="polite">
          {band.median !== null ? <><strong>{money(band.median)}</strong> per {unit} · {band.count.toLocaleString("en-US")} {band.count === 1 ? "job" : "jobs"}</>
            : <p>No comparable {rateName[unit].toLowerCase()} pay for this group yet.</p>}
        </div>
        {band.count > 0 && <>
          <h3>Jobs starting at or above</h3>
          <div className="pay-bars">
            {band.steps.map(({ count, floor }) => <a key={floor} aria-disabled={!count}
              href={count ? url + unit + "-" + floor + "&sort=pay" : undefined}
              aria-label={count + " jobs starting at " + money(floor) + " per " + unit + " or more"}>
              {money(floor)}
              <svg width="100%" height="14" aria-hidden="true">
                <rect width={count / band.count * 100 + "%"} height="14" rx="6" />
              </svg>
              <b>{count.toLocaleString("en-US")}</b>
              <Icon name="outbound" size={15} />
            </a>)}
          </div>
          <a className="chart-link" href={url + unit + "&sort=pay"}>See highest {rateName[unit].toLowerCase()} pay <Icon name="arrow" /></a>
        </>}
      </section>
      <section className="calculator-card">
        <h2>Earnings calculator</h2>
        <p>{band.median === null ? "Enter a rate from a listing." : "Start with the median or enter your own rate."}</p>
        {(["hour", "year"] as const).map(id => <div key={id} hidden={unit !== id}>
          <Calculator unit={id} rate={data[id].median ?? undefined} />
        </div>)}
        <small>{unit === "hour" ? "Assumes a flat rate for all hours. Excludes overtime premiums and bonuses." : "Assumes 12 months and 52 paid weeks. Excludes bonuses and equity."}</small>
      </section>
    </div>
    <section className="pay-method">
      <h2>Where these numbers come from</h2>
      <p><a href={url + "listed"}>{data.listed.toLocaleString("en-US")} of {data.total.toLocaleString("en-US")} listings show pay</a>. The median is the middle starting rate across comparable listings. Each job counts once, using its single rate or the low end of its range. Each bar counts all jobs that meet that minimum.</p>
      <p>Only dollar amounts with a clear hourly or yearly rate enter the charts. Pay varies by location and experience. Check currency and terms with the employer.</p>
    </section>
  </div>;
}
