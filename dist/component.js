// resources/ts/component.ts
/**
* Type an Alpine data object used inside an Interact island.
*
* The object is returned unchanged. Alpine supplies its magics and Interact
* resolves `$server` from the closest island when the component runs.
*/
function defineIslandComponent(data) {
	return data;
}
export { defineIslandComponent };
