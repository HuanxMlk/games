(() => {
  G.addItem=(id,name,kind,props={})=>{
    if(Object.hasOwn(G.ITEMS,id))throw Error('物品名称重复');
    G.ITEMS[id]={id,name,kind,stack:64,icon:'item:'+id,...props};
  };
  G.addRecipe=(id,count,ingredients,station=null,category='物品')=>{
    G.RECIPES.push({id,count,ingredients,station,category});
  };
})();
