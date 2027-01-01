import {useState} from "react";
import {leadError} from "./leadFields.mjs";

const input="mt-1 block w-full rounded-lg border border-slate-200 bg-white p-2.5 text-sm";
export function LeadPhone({value=""}:{value?:string}){
  const [message,setMessage]=useState("");
  function check(field:HTMLInputElement){
    const error=leadError({phone:field.value});
    field.setCustomValidity(error);
    setMessage(error);
  }
  return <label>Phone
    <input className={input} type="tel" name="phone" defaultValue={value} required
      aria-invalid={!!message} onInput={e=>check(e.currentTarget)} onBlur={e=>check(e.currentTarget)}
      onInvalid={e=>check(e.currentTarget)}/>
    {message && <span role="alert" className="text-sm text-rose-700">{message}</span>}
  </label>;
}

export function LeadFields({branches}:{branches:{id:string;name:string}[]}){
  return <>
    {branches.length>0 && <label>Branch<select required name="branchId" className={input}
      defaultValue={branches.length===1?branches[0].id:""}>
      <option value="">Choose branch</option>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
    </select></label>}
    <label>First name<input className={input} required name="first_name"/></label>
    <label>Last name<input className={input} name="last_name"/></label>
    <LeadPhone/>
    <label>Email, if known<input className={input} type="email" name="email"/></label>
    <label>Academic score<input className={input} name="academic_score"/></label>
    <label>Field of interest<input className={input} name="field_of_interest"/></label>
    <label>Preferred countries<input className={input} name="preferred_countries" placeholder="UK, Canada"/></label>
  </>;
}
