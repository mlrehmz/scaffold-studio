// Deterministic streaming model double for editor verification only.
const reply = "## Payment review\n\n**Confirm payment** before shipping. Keep the *failure path* visible.\n\n| Step | Result |\n| --- | --- |\n| Pay | Accepted |\n| Retry | Pending |\n\n> Ask what happens when payment fails.\n\n- Validate the cart\n- Authorize payment\n\n```ts\nconst ready = true;\n```";
Bun.serve({hostname:'127.0.0.1',port:9931,fetch: async request => {
 const body=await request.json();
 const output=body.response_format ? JSON.stringify({reply,operations:[]}) : reply;
 const encoder=new TextEncoder();
 return new Response(new ReadableStream({async start(controller){
  await Bun.sleep(700);
  for(let at=0;at<output.length;at+=9){
   if (request.signal.aborted) { controller.close(); return; }
   controller.enqueue(encoder.encode('data: '+JSON.stringify({choices:[{delta:{content:output.slice(at,at+9)}}]})+'\n\n'));
   await Bun.sleep(45);
  }
  controller.enqueue(encoder.encode('data: [DONE]\n\n'));controller.close();
 }}),{headers:{'content-type':'text/event-stream'}});
}});
